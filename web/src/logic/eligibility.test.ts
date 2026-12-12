import { expect, test } from 'vitest'
import { catalogFixture } from '../../scripts/catalogFixture'
import { loadMajor } from '../data/dataset'
import { describeLogic } from './describe'
import { nodeState, type StatusMap } from './eligibility'
import { c } from './testSample'

const b = { passedTerms: 1, inProgress: false, grade: 'B' } as const

test('CS 3622 requires two confirmed B grades', async () => {
  const course = (await loadMajor('bs-cs')).byId.get('CS 3622')!
  expect(nodeState(course, { 'CSE 1322': 'complete', 'CSE 1322L': 'complete' })).toBe('conditional')
  expect(nodeState(course, { 'CSE 1322': b, 'CSE 1322L': 'complete' })).toBe('conditional')
  expect(nodeState(course, { 'CSE 1322': b, 'CSE 1322L': { ...b, grade: 'C' } })).toBe('locked')
  expect(nodeState(course, { 'CSE 1322': b, 'CSE 1322L': b })).toBe('eligible-now')
})

test('no prereqs -> eligible-now', () => expect(nodeState(c('CSE 1321'), {})).toBe('eligible-now'))
test('own status wins', () => expect(nodeState(c('CS 3305'), { 'CS 3305': 'complete' })).toBe('complete'))
test('AND needs all', () => expect(nodeState(c('CSE 1322'), { 'CSE 1321': 'complete' })).toBe('locked'))
test('in-progress prerequisites with B minimums need confirmation', () =>
  expect(nodeState(c('CSE 1322'), { 'CSE 1321': 'in-progress', 'CSE 1321L': 'complete' })).toBe('conditional'))
test('OR satisfied by one in-graph branch with confirmed grades', () =>
  expect(nodeState(c('CS 3305'), { 'MATH 2345': 'complete', 'CSE 1322': b, 'CSE 1322L': b })).toBe('eligible-now'))
test('unmarked external prerequisite stays locked', () => expect(nodeState(c('CSE 4983'), {})).toBe('locked'))
test('coreqs do not block', () => expect(nodeState(c('CSE 1321'), {})).toBe('eligible-now'))
test('notes do not block', () => expect(nodeState(c('MATH 1190'), { 'MATH 1113': 'complete' })).toBe('eligible-now'))

test('AI 3642 in Computer Science counts AI 2000 progress from another major', async () => {
  const major = await loadMajor('bs-cs')
  const course = major.byId.get('AI 3642')!

  expect(major.byId.has('AI 2000')).toBe(false)
  expect(nodeState(course, {})).toBe('locked')
  expect(nodeState(course, { 'AI 2000': 'in-progress' })).toBe('eligible-next-term')
  expect(nodeState(course, { 'AI 2000': 'complete' })).toBe('eligible-now')
  expect(nodeState(course, { 'AI 2000': { passedTerms: 1, inProgress: false } })).toBe('eligible-now')
})

test('EDMG 4660 requires EDMG 4650 and any two distinct teaching methods courses', () => {
  const major = catalogFixture('bs-middle-grades-education')
  const course = major.byId.get('EDMG 4660')!
  const methods = ['EDMG 4401', 'EDMG 4402', 'EDMG 4403', 'EDMG 4404']
  const clinical: StatusMap = { 'EDMG 4650': 'complete' }

  expect(nodeState(course, clinical)).toBe('locked')
  for (const [i, first] of methods.entries()) {
    expect(nodeState(course, { ...clinical, [first]: 'complete' })).toBe('locked')
    for (const second of methods.slice(i + 1)) {
      const pair: StatusMap = { [first]: 'complete', [second]: 'complete' }
      expect(nodeState(course, pair)).toBe('locked')
      expect(nodeState(course, { ...clinical, ...pair })).toBe('eligible-now')
      expect(nodeState(course, { ...clinical, ...pair, [second]: 'in-progress' })).toBe('eligible-next-term')
    }
  }
})
test.each(['bm-music', 'bm-music-education'])('MUAP 3101 requires four passed semesters in %s', (id) => {
  const major = catalogFixture(id)
  const course = major.byId.get('MUAP 3101')!
  expect(major.requiredTerms.get('MUAP 2101')).toBe(4)
  expect(nodeState(course, { 'MUAP 2101': 'complete' })).toBe('locked')
  for (let passedTerms = 0; passedTerms <= 4; passedTerms++) {
    for (const inProgress of [false, true]) {
      const expected = passedTerms === 4 ? 'eligible-now' : passedTerms === 3 && inProgress ? 'eligible-next-term' : 'locked'
      expect(nodeState(course, { 'MUAP 2101': { passedTerms, inProgress } })).toBe(expected)
    }
  }
})

test('ECON 2106 shows its math prerequisite and stays conditional without MATH 1001', () => {
  const major = catalogFixture('ba-asian-studies')
  const course = major.byId.get('ECON 2106')!

  expect(describeLogic(course.prereqs)).toBe('MATH 1001 or higher')
  expect(nodeState(course, {})).toBe('conditional')
  expect(nodeState(course, { 'MATH 1111': 'complete' })).toBe('conditional')
  expect(nodeState(course, { 'MATH 1001': 'in-progress' })).toBe('eligible-next-term')
  expect(nodeState(course, { 'MATH 1001': 'complete' })).toBe('eligible-now')
  expect(nodeState(course, { 'ECON 2106': 'complete' })).toBe('complete')
})

test('IS 2200 also requires ENGL 1101 before the math rule can make eligibility conditional', () => {
  const major = catalogFixture('bba-information-systems')
  const course = major.byId.get('IS 2200')!

  expect(nodeState(course, {})).toBe('locked')
  expect(nodeState(course, { 'MATH 1001': 'complete' })).toBe('locked')
  expect(nodeState(course, { 'ENGL 1101': 'complete' })).toBe('conditional')
  expect(nodeState(course, { 'ENGL 1101': 'complete', 'MATH 1001': 'complete' })).toBe('eligible-now')
})

test('placement or permission can qualify without bypassing an independent requirement', () => {
  const courses = catalogFixture('bs-biology').byId
  const chem = courses.get('CHEM 1212')!
  expect(nodeState(chem, {})).toBe('locked')
  expect(nodeState(chem, { 'CHEM 1211': 'complete' })).toBe('conditional')
  expect(nodeState(chem, { 'CHEM 1211': 'complete', 'MATH 1111': 'complete' })).toBe('eligible-now')
  expect(nodeState(courses.get('STAT 3125')!, {})).toBe('conditional')
  const calc = catalogFixture('bs-cs').byId.get('MATH 1190')!
  expect(nodeState(calc, {})).toBe('conditional')
  expect(nodeState(calc, { 'MATH 1113': 'complete' })).toBe('eligible-now')
})

test('only the IT 3123 branch of CSE 3801 permits concurrent enrollment', () => {
  const course = catalogFixture('bs-cs').byId.get('CSE 3801')!
  expect(nodeState(course, {})).toBe('locked')
  expect(nodeState(course, { 'IT 3123': 'in-progress' })).toBe('eligible-now')
  expect(nodeState(course, { 'CSE 1322': 'in-progress', 'CSE 1322L': 'complete' })).toBe('eligible-next-term')
  expect(describeLogic(course.prereqs)).toContain('may be taken concurrently')
})

test.each(['STAT 7010', 'STAT 8220'])('%s explains the source of its B minimums', (id) => {
  expect(catalogFixture('ms-dsa').byId.get(id)!.notes.join(' ')).toMatch(/Banner.*catalog/)
})

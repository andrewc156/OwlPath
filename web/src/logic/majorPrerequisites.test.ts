import { expect, test } from 'vitest'
import { catalogFixture } from '../../scripts/catalogFixture'
import { nodeState } from './eligibility'

test.each([
  ['ba-modern-language-and-culture', 'MATH 1101', 'MATH 1111'],
  ['bba-accounting', 'MATH 1111', 'MATH 1101'],
])('ECON 2300 uses the applicable math course in %s', (major, required, other) => {
  const dataset = catalogFixture(major)
  const course = dataset.byId.get('ECON 2300')!
  expect(course.prereqs).toEqual({ kind: 'course', id: required, minGrade: 'C' })
  expect(dataset.byId.has(required)).toBe(true)
  expect(nodeState(course, { [other]: 'complete' })).toBe('locked')
  expect(nodeState(course, { [required]: 'in-progress' })).toBe('eligible-next-term')
  expect(nodeState(course, { [required]: 'complete' })).toBe('eligible-now')
})

test('an unresolved major rule reports conditional eligibility and preserves recorded progress', () => {
  const course = catalogFixture('bs-cybersecurity').byId.get('ECON 2300')!
  expect(nodeState(course, { 'MATH 1111': 'complete' })).toBe('conditional')
  expect(nodeState(course, { 'MATH 1101': 'complete' })).toBe('conditional')
  expect(nodeState(course, { 'ECON 2300': 'complete' })).toBe('complete')
})

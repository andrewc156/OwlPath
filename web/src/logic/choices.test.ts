import { expect, test } from 'vitest'
import { choicesForCourse, choiceLabel, hiddenCourses, shownPartners } from './choices'

test('each requirement retains its complete options when selecting any member', () => {
  const sequence = [['ARED 6650', 'ARED 6660'], ['ECE 6650', 'ECE 6660']]
  const choices = [sequence, [['ARED 6660'], ['OTHER']]]
  expect(choicesForCourse(choices, 'ARED 6660')).toEqual(choices)
  expect(choicesForCourse(choices, 'ECE 6660')).toEqual([sequence])
  expect(choicesForCourse(choices, 'MISSING')).toEqual([])
  expect(choiceLabel([sequence], 'ARED 6660')).toBe('and ARED 6650')
})

const choices = [[['STAT 3120'], ['STAT 3125']], [['DATA 4030'], ['DATA 4140']]]
const less = new Set(['STAT 3125', 'DATA 4140'])
const hidden = (status: Record<string, 'complete' | 'in-progress' | 'not-taken'>, selected: string | null) =>
  [...hiddenCourses(less, choices, status, selected)].sort()

test('less common options are hidden by default', () => expect(hidden({}, null)).toEqual(['DATA 4140', 'STAT 3125']))
test('selecting the usual option reveals the other', () => expect(hidden({}, 'STAT 3120')).toEqual(['DATA 4140']))
test('selecting a hidden option (from search) shows it', () => expect(hidden({}, 'STAT 3125')).toEqual(['DATA 4140']))
test('a marked hidden option stays visible', () => {
  expect(hidden({ 'STAT 3125': 'complete', 'DATA 4140': 'in-progress' }, null)).toEqual([])
  expect(hidden({ 'STAT 3125': 'not-taken' }, null)).toEqual(['DATA 4140', 'STAT 3125'])
})
test('shownPartners pairs each hidden option with a shown one', () =>
  expect(shownPartners(less, choices)).toEqual(new Map([['STAT 3125', 'STAT 3120'], ['DATA 4140', 'DATA 4030']])))

test('selecting a sequence reveals all of its members and alternative options', () => {
  const choices = [[['A', 'B'], ['C', 'D'], ['E']]]
  const hidden = new Set(['B', 'D'])
  expect(hiddenCourses(hidden, choices, {}, 'A')).toEqual(new Set())
  expect(shownPartners(hidden, choices)).toEqual(new Map([['B', 'E'], ['D', 'E']]))
})

test('selecting DATA 4030 reveals STAT 3125 through the prerequisite chain', () => {
  expect([...hiddenCourses(less, choices, {}, 'DATA 4030', new Set(['STAT 3125']))]).toEqual([])
})

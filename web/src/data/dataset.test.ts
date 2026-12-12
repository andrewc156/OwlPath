import { expect, test } from 'vitest'
import { indexOrSample, loadIndex, loadMajor, type MajorEntry } from './dataset'

const entry = (id: string): MajorEntry => ({ id, name: id, level: 'undergraduate', checked: true, college: 'College X' })

test('falls back to the sample when there is no index', () => {
  expect(indexOrSample([]).map((m) => m.id)).toEqual(['bs-cs'])
})

test('a production build never falls back to the sample', () => {
  expect(() => indexOrSample([], true)).toThrow(/no reviewed dataset/)
  expect(indexOrSample([entry('bs-cs')], true)).toHaveLength(1)
})

test('loadIndex lists only undergraduate CCSE majors with their review flags', () => {
  const majors = loadIndex()
  const ids = majors.map((m) => m.id)
  expect(ids).toContain('bs-cs')
  expect(ids).toContain('bs-dsa')
  expect(ids).not.toContain('ms-dsa')
  expect(ids).not.toContain('bs-cybersecurity')
  expect(majors.every((m) => m.level === 'undergraduate')).toBe(true)
  expect(majors.every((m) => m.college === 'College of Computing and Software Engineering')).toBe(true)
  expect(majors.every((m) => typeof m.checked === 'boolean')).toBe(true)
})

test('loadMajor loads an undergraduate CCSE map and rejects graduate, other-college and unknown ids', async () => {
  expect((await loadMajor('bs-cs')).program.id).toBe('bs-cs')
  await expect(loadMajor('ms-dsa')).rejects.toThrow(/unknown major/)
  await expect(loadMajor('bs-cybersecurity')).rejects.toThrow(/unknown major/)
  await expect(loadMajor('nope')).rejects.toThrow()
})

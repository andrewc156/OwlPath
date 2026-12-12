import { expect, test } from 'vitest'
import type { MajorEntry } from '../data/dataset'
import { searchMajors } from './majorSearch'

const CCSE = 'College of Computing and Software Engineering'
const COLES = 'Coles College of Business'
const e = (id: string, name: string, level: MajorEntry['level'], college: string, checked = false): MajorEntry =>
  ({ id, name, level, checked, college })
const entries = [
  e('ms-dsa', 'MS Data Science and Analytics', 'graduate', CCSE, true),
  e('bs-cs', 'BS Computer Science', 'undergraduate', CCSE, true),
  e('bsswe', 'BSSWE Software Engineering', 'undergraduate', CCSE),
  e('bba-accounting', 'BBA Accounting', 'undergraduate', COLES),
  e('bas-it', 'BAS Information Technology', 'undergraduate', CCSE),
]

test('lists all majors alphabetically by name across colleges and levels', () => {
  expect(searchMajors(entries, '').map((m) => m.id)).toEqual([
    'bas-it', 'bba-accounting', 'bs-cs', 'bsswe', 'ms-dsa',
  ])
})

test('matches name, id or college case-insensitively and sorts the matches', () => {
  const ids = (query: string) => searchMajors(entries, query).map((m) => m.id)
  expect(ids(' BS-CS ')).toEqual(['bs-cs'])
  expect(ids('science')).toEqual(['bs-cs', 'ms-dsa'])
  expect(ids('computing')).toEqual(['bas-it', 'bs-cs', 'bsswe', 'ms-dsa'])
  expect(ids('zzz')).toEqual([])
})

test('the full catalog finds dual masters by paired degree and keeps them outside CCSE', async () => {
  const { readFileSync } = await import('node:fs')
  const catalog: MajorEntry[] = JSON.parse(readFileSync(
    new URL('../../../data/2026-2027/majors.json', import.meta.url), 'utf8'))
  const pairs = ['MBA/MSCM', 'MBA/MPA', 'MBA/MSTML', 'MPA/MSCJ', 'MPA/MAIGC', 'MBA/MSW']
  expect(searchMajors(catalog, 'dual master')).toHaveLength(pairs.length)
  for (const pair of pairs) {
    const found = searchMajors(catalog, pair)
    expect(found).toHaveLength(1)
    expect(found[0].id).toBe(pair.toLowerCase().replace('/', '-'))
    expect(found[0].college).not.toBe(CCSE)
    expect(found[0].level).toBe('graduate')
  }
})

import type { MajorEntry } from '../data/dataset'

export function searchMajors(entries: MajorEntry[], query: string): MajorEntry[] {
  const q = query.trim().toLowerCase()
  return entries
    .filter((m) => m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q) || m.college.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name))
}

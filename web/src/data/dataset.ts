import majors from 'virtual:owlpath-majors'
import { normalize } from './normalize'
import type { Dataset, NDataset } from './types'

/** `source` value of the hand-written sample; production builds refuse it. */
export const SAMPLE_SOURCE = 'SAMPLE'

export type MajorEntry = { id: string; name: string; level: 'undergraduate' | 'graduate'; checked: boolean; college: string; listingsRetrieved?: string; reviewedOn?: string }

// Local previews only (npm run dev, build:sample). The sample is loaded lazily and the branch folds away in a
// production build, so it never reaches the shipped bundle.
const SAMPLE_ENTRY: MajorEntry = { id: 'bs-cs', name: 'BS Computer Science (sample)', level: 'undergraduate', checked: true, college: 'College of Computing and Software Engineering' }

/**
 * The sample is only for local previews when the catalog index is unavailable.
 */
export function indexOrSample(index: MajorEntry[], production = false): MajorEntry[] {
  if (index.length > 0) return index
  if (production) throw new Error('OwlPath: no reviewed dataset was bundled; refusing to show sample data')
  return [SAMPLE_ENTRY]
}

export function loadIndex(): MajorEntry[] {
  return indexOrSample(majors, import.meta.env.PROD && !import.meta.env.VITE_ALLOW_SAMPLE)
}

/** Loads one major's data. Rejects for an unknown id. */
export async function loadMajor(id: string): Promise<NDataset> {
  const major = majors.find((m) => m.id === id)
  if (major) return normalize(await major.load())
  if (!(import.meta.env.PROD && !import.meta.env.VITE_ALLOW_SAMPLE) && majors.length === 0 && id === SAMPLE_ENTRY.id) {
    return normalize((await import('./sample.json')).default as Dataset)
  }
  throw new Error(`OwlPath: unknown major ${id}`)
}

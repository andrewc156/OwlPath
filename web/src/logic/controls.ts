import type { FocusRequest } from '../components/GraphView'

export type MajorState = { major: string; selected: string | null; filter: number | null; focus: FocusRequest | null }

/** A course or filter from one major may not exist in another, so switching clears them. */
export function switchMajor(_state: MajorState, major: string): MajorState {
  return { major, selected: null, filter: null, focus: null }
}

export const RESET_TEXT = 'Reset all progress? This marks every course as not taken in every major.'

export function askAndReset(confirm: (text: string) => boolean, onReset: () => void): void {
  if (confirm(RESET_TEXT)) onReset()
}

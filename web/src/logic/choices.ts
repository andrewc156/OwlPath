import type { NChoice } from '../data/types'
import type { StatusMap } from './eligibility'

/** Keep whole requirements so the panel can show the courses that belong together. */
export function choicesForCourse(choices: NChoice[], id: string): NChoice[] {
  return choices.filter((choice) => choice.some((option) => option.includes(id)))
}

/** Compact graph label. The detail panel lists every option in full. */
export function choiceLabel(choices: NChoice[], id: string): string {
  const matches = choicesForCourse(choices, id)
  if (!matches.length) return ''
  if (matches.length > 1) return 'program option'
  const [choice] = matches
  const selected = choice.filter((option) => option.includes(id))
  if (selected.length === 1 && selected[0].length > 1) {
    return `and ${selected[0].filter((course) => course !== id).join(' + ')}`
  }
  if (choice.some((option) => option.length > 1)) return 'program option'
  return `or ${choice.flat().filter((course) => course !== id).join(' / ')}`
}

/** Selecting any member reveals the full choice, including hidden members of the selected option. */
export function hiddenCourses(lessCommon: Set<string>, choices: NChoice[], status: StatusMap,
  selected: string | null, ancestors?: ReadonlySet<string>): Set<string> {
  const revealed = new Set(selected ? choicesForCourse(choices, selected).flat(2) : [])
  return new Set([...lessCommon].filter((id) => !revealed.has(id) && !ancestors?.has(id) && (status[id] ?? 'not-taken') === 'not-taken'))
}

/** Anchor each hidden course to a course from a fully visible alternative for layout. */
export function shownPartners(lessCommon: Set<string>, choices: NChoice[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const id of lessCommon) {
    const shown = choicesForCourse(choices, id).flat().find((option) => option.every((course) => !lessCommon.has(course)))
    if (shown) out.set(id, shown[0])
  }
  return out
}

/** Which options most students take, when the major marks the others as less common. */
export function usualNote(id: string, choice: NChoice, lessCommon: Set<string>): string {
  const shown = choice.filter((option) => option.every((course) => !lessCommon.has(course)))
  if (!shown.length || shown.length === choice.length) return ''
  const selected = shown.filter((option) => option.includes(id))
  const usual = selected.length ? selected : shown
  return `Most students take ${usual.map((option) => option.join(' and ')).join(' or ')}${selected.length ? '' : ' instead'}.`
}

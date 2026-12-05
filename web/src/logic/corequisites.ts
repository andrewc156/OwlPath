import type { NExpr } from '../data/types'

/** Each item is required, but an OR and its complete alternatives stay together. */
export function corequisiteGroups(expr: NExpr): { expr: NExpr; optionGroup?: number }[] {
  const splitAnd = (part: NExpr): NExpr[] => part.kind === 'and' ? part.children.flatMap(splitAnd) : [part]
  const groups = splitAnd(expr)
  const multiple = groups.filter((group) => group.kind === 'or').length > 1
  let number = 0
  return groups.map((group) => group.kind === 'or' && multiple
    ? { expr: group, optionGroup: ++number }
    : { expr: group })
}

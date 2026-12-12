import type { Dataset, Logic, NCourse, NDataset, NExpr } from './types'

function normalizeLogic(logic: Logic, requiredTerms: Map<string, number>): NExpr {
  if (typeof logic === 'string') return { kind: 'course', id: logic, minGrade: 'C' }
  if ('qualification' in logic) return { kind: 'qualification', text: logic.qualification }
  if ('and' in logic) return { kind: 'and', children: logic.and.map((child) => normalizeLogic(child, requiredTerms)) }
  if ('or' in logic) return { kind: 'or', children: logic.or.map((child) => normalizeLogic(child, requiredTerms)) }
  if ('course' in logic) {
    if (logic.minTerms) requiredTerms.set(logic.course, Math.max(requiredTerms.get(logic.course) ?? 1, logic.minTerms))
    return { kind: 'course', id: logic.course, minGrade: logic.minGrade ?? 'C', minTerms: logic.minTerms,
      ...(logic.inactive && { inactive: true }), ...(logic.concurrent && { concurrent: true }) }
  }
  if ('courseOrHigher' in logic) return { kind: 'course-or-higher', id: logic.courseOrHigher, minGrade: logic.minGrade ?? 'C' }
  return { kind: 'external', id: logic.external, minGrade: logic.minGrade ?? 'C', minTerms: logic.minTerms,
      ...(logic.inactive && { inactive: true }), ...(logic.concurrent && { concurrent: true }) }
}

export function normalize(dataset: Dataset): NDataset {
  const requiredTerms = new Map<string, number>()
  const courses: NCourse[] = dataset.courses.map((c) => ({
    ...c,
    prereqs: c.prereqs === null ? null : normalizeLogic(c.prereqs, requiredTerms),
    coreqs: c.coreqs === null ? null : normalizeLogic(c.coreqs, requiredTerms),
  }))
  return {
    catalogYear: dataset.catalogYear,
    source: dataset.source,
    program: dataset.program,
    choices: dataset.choices.map((choice) => choice.map((option) => typeof option === 'string' ? [option] : option)),
    lessCommon: new Set(dataset.lessCommon ?? []),
    checked: dataset.checked ?? false,
    courses,
    requiredTerms,
    byId: new Map(courses.map((c) => [c.id, c])),
  }
}

import type { NCourse, NExpr } from '../data/types'

export type Status = 'not-taken' | 'in-progress' | 'complete'
export type TermProgress = { passedTerms: number; inProgress: boolean }
export type CourseProgress = Status | TermProgress

export function passedTerms(progress?: CourseProgress): number {
  if (typeof progress === 'object') return progress.passedTerms
  return progress === 'complete' ? 1 : 0
}

export function currentStatus(progress?: CourseProgress): Status {
  if (typeof progress !== 'object') return progress ?? 'not-taken'
  if (progress.inProgress) return 'in-progress'
  return progress.passedTerms > 0 ? 'complete' : 'not-taken'
}

/** A missing key means "not-taken". */
export type StatusMap = Record<string, CourseProgress>
export type NodeState = 'complete' | 'in-progress' | 'eligible-now' | 'eligible-next-term' | 'conditional' | 'locked'

/** null is satisfied; external leaves never are. Coreqs and notes are not inputs here. */
export function evaluate(expr: NExpr | null, status: StatusMap, countInProgress: boolean): boolean {
  if (expr === null) return true
  switch (expr.kind) {
    case 'and':
      return expr.children.every((e) => evaluate(e, status, countInProgress))
    case 'or':
      return expr.children.some((e) => evaluate(e, status, countInProgress))
    case 'external':
      return false
    case 'course': {
      const s = status[expr.id]
      const currentTerm = countInProgress && currentStatus(s) === 'in-progress' ? 1 : 0
      return passedTerms(s) + currentTerm >= (expr.minTerms ?? 1)
    }
  }
}

export function nodeState(course: NCourse, status: StatusMap): NodeState {
  const own = currentStatus(status[course.id])
  if (own === 'complete' || own === 'in-progress') return own
  if (course.majorDependentPrereqs) return 'conditional'
  if (evaluate(course.prereqs, status, false)) return 'eligible-now'
  if (evaluate(course.prereqs, status, true)) return 'eligible-next-term'
  return 'locked'
}

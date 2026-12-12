import type { Grade, NCourse, NExpr } from '../data/types'

export type Status = 'not-taken' | 'in-progress' | 'complete'
export type TermProgress = { passedTerms: number; inProgress: boolean; grade?: Grade }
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

type RequirementState = boolean | 'conditional'

/** Evaluate a requirement against shared progress, including courses outside the current program. */
function evaluateRequirement(expr: NExpr | null, status: StatusMap, countInProgress: boolean): RequirementState {
  if (expr === null) return true
  switch (expr.kind) {
    case 'qualification': return 'conditional'
    case 'and':
    case 'or': {
      const decisive = expr.kind === 'or'
      let result: RequirementState = !decisive
      for (const child of expr.children) {
        const state = evaluateRequirement(child, status, countInProgress)
        if (state === decisive) return decisive
        if (state === 'conditional') result = state
      }
      return result
    }
    case 'external':
    case 'course':
    case 'course-or-higher': {
      const progress = status[expr.id]
      const concurrent = expr.kind !== 'course-or-higher' && expr.concurrent
      const currentTerm = (countInProgress || concurrent) && currentStatus(progress) === 'in-progress' ? 1 : 0
      const terms = passedTerms(progress) + currentTerm
      if (expr.kind === 'course-or-higher' && !terms) return 'conditional'
      if (expr.kind !== 'course-or-higher' && terms < (expr.minTerms ?? 1)) return false
      const grade = typeof progress === 'object' ? progress.grade : undefined
      // Legacy completion implies the standard C threshold, never a higher grade.
      if (!grade) return expr.minGrade === 'A' || expr.minGrade === 'B' ? 'conditional' : true
      if (grade <= expr.minGrade) return true
      return currentTerm || expr.kind === 'course-or-higher' ? 'conditional' : false
    }
  }
}

export function evaluate(expr: NExpr | null, status: StatusMap, countInProgress: boolean): boolean {
  return evaluateRequirement(expr, status, countInProgress) === true
}

export function nodeState(course: NCourse, status: StatusMap): NodeState {
  const own = currentStatus(status[course.id])
  if (own === 'complete' || own === 'in-progress') return own
  if (course.majorDependentPrereqs) return 'conditional'
  if (evaluate(course.prereqs, status, false)) return 'eligible-now'
  const nextTerm = evaluateRequirement(course.prereqs, status, true)
  if (nextTerm === true) return 'eligible-next-term'
  if (nextTerm === 'conditional') return 'conditional'
  return 'locked'
}

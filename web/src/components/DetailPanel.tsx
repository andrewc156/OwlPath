import type { NCourse, NExpr } from '../data/types'
import { currentStatus, passedTerms, type CourseProgress, type Status, type StatusMap } from '../logic/eligibility'
import { usualNote } from '../logic/choices'
import { describeLogic } from '../logic/describe'

type Props = {
  requiredTerms?: number
  course: NCourse
  /** Other courses that satisfy the same either/or program requirement. */
  choiceWith: string[]
  /** Options most students skip, so the panel can say which one is usual. */
  lessCommon: Set<string>
  /** Open another course, e.g. the other option of an either/or. */
  onSelectCourse: (id: string) => void
  status: StatusMap
  onStatus: (id: string, s: CourseProgress) => void
  onClose: () => void
}

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: 'not-taken', label: 'Not taken' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'complete', label: 'Complete' },
]

function courseLeaves(expr: NExpr | null, out: string[] = []): string[] {
  if (!expr) return out
  if (expr.kind === 'course') out.push(expr.id)
  else if (expr.kind === 'and' || expr.kind === 'or') expr.children.forEach((e) => courseLeaves(e, out))
  return out
}

export function DetailPanel({ requiredTerms, course, choiceWith, lessCommon, onSelectCourse, status, onStatus, onClose }: Props) {
  const progress = status[course.id]
  const current = currentStatus(progress)
  const passed = passedTerms(progress)
  const inProgress = current === 'in-progress'
  const coreqIds = [...new Set(courseLeaves(course.coreqs))]
  return (
    <aside className="detail-panel" aria-label={`${course.id} details`}>
      <button className="close" onClick={onClose} aria-label="Close details">×</button>
      <h2>{course.id}</h2>
      <p className="detail-title">{course.title}</p>
      <p className="muted">{course.credits} credit hours</p>
      <p>{course.description}</p>
      {choiceWith.length > 0 && (
        <p className="choice-note">
          Program requirement: take one of {course.id} or{' '}
          {choiceWith.map((id, i) => (
            <span key={id}>
              {i > 0 && ' or '}
              <button className="link-button" onClick={() => onSelectCourse(id)}>{id}</button>
            </span>
          ))}
          .{' '}
          {usualNote(course.id, choiceWith, lessCommon)}
        </p>
      )}

      <h3>Prerequisites</h3>
      <p>{course.majorDependentPrereqs ? 'Depends on your major. See the rules below.' : describeLogic(course.prereqs)}</p>

      {course.coreqs && (
        <>
          <h3>Take with</h3>
          <p>{describeLogic(course.coreqs)}</p>
          <ul className="coreq-list">
            {coreqIds.map((id) => {
              const s = currentStatus(status[id])
              const met = s === 'complete' || s === 'in-progress'
              return <li key={id}>{met ? '✓' : '○'} {id} {met ? '(met)' : '(take with)'}</li>
            })}
          </ul>
        </>
      )}

      {course.notes.length > 0 && (
        <>
          <h3>Notes</h3>
          <ul>{course.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </>
      )}

      <h3>My status</h3>
      {requiredTerms || typeof progress === 'object' ? (
        <div className="term-progress">
          <label>Passed semesters{' '}
            <input type="number" min="0" step="1" value={passed} onChange={(event) => {
              const count = event.currentTarget.value === '' ? 0 : event.currentTarget.valueAsNumber
              if (Number.isSafeInteger(count) && count >= 0) onStatus(course.id, { passedTerms: count, inProgress })
            }} />
          </label>
          <label>
            <input type="checkbox" checked={inProgress}
              onChange={(event) => onStatus(course.id, { passedTerms: passed, inProgress: event.target.checked })} />
            In progress this semester
          </label>
        </div>
      ) : (
        <div className="status-control" role="radiogroup" aria-label="My status">
          {STATUS_OPTIONS.map((o) => (
            <label key={o.value} className={current === o.value ? 'active' : ''}>
              <input type="radio" name={`status-${course.id}`} value={o.value} checked={current === o.value}
                onChange={() => onStatus(course.id, o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      )}

      <p><a href={course.catalogUrl} target="_blank" rel="noopener">View in catalog ↗</a></p>
    </aside>
  )
}

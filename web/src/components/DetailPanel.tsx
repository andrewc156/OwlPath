import type { Ref } from 'react'
import type { Grade, NChoice, NCourse } from '../data/types'
import { corequisiteGroups } from '../logic/corequisites'
import { currentStatus, evaluate, passedTerms, type CourseProgress, type Status, type StatusMap } from '../logic/eligibility'
import { ProgramRequirement } from './ProgramRequirement'
import { describeLogic } from '../logic/describe'

type Props = {
  requiredTerms?: number
  course: NCourse
  /** Every program choice that contains this course, in complete alternatives. */
  choices: NChoice[]
  /** Options most students skip, so the panel can say which one is usual. */
  lessCommon: Set<string>
  /** Open another course, e.g. the other option of an either/or. */
  onSelectCourse: (id: string) => void
  status: StatusMap
  onStatus: (id: string, s: CourseProgress) => void
  onClose: () => void
  closeButtonRef?: Ref<HTMLButtonElement>
}

const STATUS_OPTIONS: { value: Status; label: string }[] = [
  { value: 'not-taken', label: 'Not taken' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'complete', label: 'Complete' },
]

export function DetailPanel({ requiredTerms, course, choices, lessCommon, onSelectCourse, status, onStatus, onClose, closeButtonRef }: Props) {
  const progress = status[course.id]
  const current = currentStatus(progress)
  const grade = typeof progress === 'object' ? progress.grade : undefined
  const passed = passedTerms(progress)
  const inProgress = current === 'in-progress'
  return (
    <aside className="detail-panel" aria-label={`${course.id} details`}>
      <button ref={closeButtonRef} className="close" onClick={onClose} aria-label="Close details">×</button>
      <h2>{course.id}</h2>
      <p className="detail-title">{course.title}</p>
      <p className="muted">{course.credits} credit hours</p>
      <p>{course.description.trim() ? course.description : 'No catalog description available.'}</p>
      {choices.map((choice, i) => (
        <ProgramRequirement key={i} choice={choice} id={course.id} lessCommon={lessCommon} onSelectCourse={onSelectCourse} />
      ))}

      <h3>Prerequisites</h3>
      <p>{course.majorDependentPrereqs ? 'Depends on your major. See the rules below.' : describeLogic(course.prereqs)}</p>

      {course.coreqs && (
        <>
          <h3>Take with</h3>
          <ul className="coreq-list">
            {corequisiteGroups(course.coreqs).map(({ expr, optionGroup }, index) => {
              const met = evaluate(expr, status, true)
              const progress = met ? 'met' : expr.kind === 'course' ? 'take with' : 'unverified'
              return (
                <li key={index}>
                  <span aria-hidden="true">{met ? '✓' : '○'}</span>{' '}
                  {optionGroup && <strong>Option group {optionGroup} · </strong>}
                  {describeLogic(expr)} ({progress})
                </li>
              )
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
      {requiredTerms || (typeof progress === 'object' && (progress.passedTerms > 1 || progress.inProgress)) ? (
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

      {current === 'complete' && !requiredTerms && passed === 1 && (
        <label>Grade earned{' '}
          <select value={grade ?? ''} onChange={(event) => {
            const value = event.target.value as Grade | ''
            onStatus(course.id, value ? { passedTerms: 1, inProgress: false, grade: value } : 'complete')
          }}>
            <option value="">Unspecified</option>
            {['A', 'B', 'C', 'D'].map((g) => <option key={g}>{g}</option>)}
          </select>
        </label>
      )}
      <p className="muted">Completion assumes at least a C. For an A or B minimum, eligibility stays conditional until you enter the required grade.</p>
      <p><a href={course.catalogUrl} target="_blank" rel="noopener">View in catalog ↗</a></p>
    </aside>
  )
}

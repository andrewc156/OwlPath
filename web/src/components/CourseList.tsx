import { useState } from 'react'
import type { NCourse } from '../data/types'
import type { NodeState } from '../logic/eligibility'
import { searchCourses } from '../logic/search'
import { STATE_LABEL } from './stateLabels'

type Props = {
  concealed?: boolean
  courses: NCourse[]
  states: Record<string, NodeState>
  visible: Set<string> | null
  hidden: Set<string>
  onSelect: (id: string) => void
}

/** Small-screen replacement for the graph. */
export function CourseList({ concealed, courses, states, visible, hidden, onSelect }: Props) {
  const [query, setQuery] = useState('')
  const hasQuery = query.trim().length > 0
  const shown = hasQuery
    ? searchCourses(courses, query)
    : courses.filter((c) => !hidden.has(c.id) && (visible === null || visible.has(c.id)))
      .sort((a, b) => a.id.localeCompare(b.id))
  return (
    <div className="course-list" hidden={concealed}>
      <input type="search" placeholder="Search courses" aria-label="Search courses" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p className="course-list-empty" role="status">
        {shown.length === 0 ? (hasQuery ? 'No courses match your search.' : 'No courses match these filters.') : null}
      </p>
      <ul>
        {shown.map((c) => {
          const label = STATE_LABEL[states[c.id] ?? 'locked']
          return (
            <li key={c.id}>
              <button className={`state-${states[c.id]}`} onClick={() => onSelect(c.id)}>
                <span className="cl-id">{c.id}</span>
                <span className="cl-title">{c.title}</span>
                <span className="cl-state"><span aria-hidden="true">{label.symbol}</span> {label.text}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

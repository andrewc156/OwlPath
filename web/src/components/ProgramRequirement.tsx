import { Fragment } from 'react'
import type { NChoice } from '../data/types'
import { usualNote } from '../logic/choices'

type Props = {
  choice: NChoice
  id: string
  lessCommon: Set<string>
  onSelectCourse: (courseId: string) => void
}

export function ProgramRequirement({ choice, id, lessCommon, onSelectCourse }: Props) {
  const options = [...choice.filter((option) => option.includes(id)), ...choice.filter((option) => !option.includes(id))]
  const link = (courseId: string) => courseId === id ? courseId : (
    <button className="link-button" onClick={() => onSelectCourse(courseId)}>{courseId}</button>
  )
  const usual = usualNote(id, choice, lessCommon)
  if (choice.every((option) => option.length === 1)) {
    return (
      <p className="choice-note">
        Program requirement: take one of {options.map(([courseId], i) => (
          <Fragment key={i}>{i > 0 && ' or '}{link(courseId)}</Fragment>
        ))}. {usual}
      </p>
    )
  }
  return (
    <div className="choice-note">
      <p>Program requirement: complete one of these options.</p>
      <ul>
        {options.map((option, i) => (
          <li key={i}>
            {option.map((courseId, j) => <Fragment key={j}>{j > 0 && ' and '}{link(courseId)}</Fragment>)}
          </li>
        ))}
      </ul>
      {usual && <p>{usual}</p>}
    </div>
  )
}

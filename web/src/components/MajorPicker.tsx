import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MajorEntry } from '../data/dataset'
import { searchMajors } from '../logic/majorSearch'

type Props = { majors: MajorEntry[]; value: string; onChange: (id: string) => void }

export function MajorPicker({ majors, value, onChange }: Props) {
  const uid = useId()
  const listId = `${uid}-list`
  const current = majors.find((m) => m.id === value)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const scrollToActive = useRef(true)

  const matches = useMemo(() => searchMajors(majors, query), [majors, query])
  const active = matches[activeIndex]
  const optionId = (id: string) => `${uid}-option-${id}`
  const activeId = open && active ? optionId(active.id) : undefined

  useLayoutEffect(() => {
    if (activeId && scrollToActive.current) {
      document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
    }
  }, [activeId])

  const close = () => { setOpen(false); setQuery('') }
  const choose = (id: string) => { close(); onChange(id) }
  const move = (delta: number) => {
    scrollToActive.current = true
    setOpen(true)
    if (matches.length > 0) {
      const start = open ? activeIndex : Math.max(0, matches.findIndex((m) => m.id === value))
      setActiveIndex((start + delta + matches.length) % matches.length)
    }
  }
  const show = () => { if (!open) move(0) }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
    else if (e.key === 'Enter' && open && active) { e.preventDefault(); choose(active.id) }
    else if (e.key === 'Escape' && open) { e.preventDefault(); close() }
  }

  return (
    <div className="major-picker">
      <label htmlFor={`${uid}-input`}>CCSE major</label>
      <input id={`${uid}-input`} type="text" role="combobox" autoComplete="off" spellCheck={false}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-autocomplete="list"
        aria-activedescendant={activeId}
        placeholder="Search CCSE majors"
        value={open ? query : current?.name ?? ''}
        onFocus={(e) => { show(); e.currentTarget.select() }}
        onClick={show}
        onChange={(e) => {
          scrollToActive.current = true
          setOpen(true)
          setQuery(e.target.value)
          setActiveIndex(0)
        }}
        onBlur={close} onKeyDown={onKeyDown} />
      {open && (
        <div id={listId} role="listbox" aria-label="CCSE majors" className="major-list">
          {matches.length === 0 && <div role="option" aria-disabled="true" className="major-empty">No matching CCSE majors.</div>}
          {matches.map((major, index) => (
            <div key={major.id} id={optionId(major.id)} role="option" aria-selected={major.id === value}
              className={`major-option${index === activeIndex ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => {
                scrollToActive.current = false
                setActiveIndex(index)
              }}
              onClick={() => choose(major.id)}>
              {major.name}
              {!major.checked && <span className="major-tag">not yet checked</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

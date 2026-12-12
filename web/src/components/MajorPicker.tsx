import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MajorEntry } from '../data/dataset'
import { collegeKey, groupMajors, levelKey, pickerRows } from '../logic/majorSearch'
import type { PickerRow } from '../logic/majorSearch'

type Props = { majors: MajorEntry[]; value: string; onChange: (id: string) => void }

/**
 * A combobox grouped by level, then college. Each level and each college is a row that opens and closes what's
 * under it (the current major's level and college start open); typing searches every major and opens everything
 * with a match. During search, only majors can be activated. Escape closes the picker.
 */
export function MajorPicker({ majors, value, onChange }: Props) {
  const uid = useId()
  const listId = `${uid}-list`
  const current = majors.find((m) => m.id === value)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeKey, setActiveKey] = useState<string>()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const scrollToActive = useRef(true)

  const searching = query.trim() !== ''
  const flat = useMemo(() => pickerRows(groupMajors(majors, query), expanded, searching), [majors, query, expanded, searching])
  const navigable = searching ? flat.filter((row) => row.kind === 'major') : flat
  const activeIndex = Math.max(0, navigable.findIndex((row) => row.key === activeKey))
  const active = navigable[activeIndex]
  const rowId = (key: string) => `${uid}-row-${key.replace(/[^a-z0-9-]/gi, '_')}`
  const activeId = open && active ? rowId(active.key) : undefined

  useLayoutEffect(() => {
    if (activeId && scrollToActive.current) {
      document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
    }
  }, [activeId])

  const close = () => { setOpen(false); setQuery('') }
  const choose = (id: string) => { close(); onChange(id) }
  const toggle = (key: string) => setExpanded((s) => {
    const next = new Set(s)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })
  const show = (delta = 0) => {
    if (open) return
    scrollToActive.current = true
    setOpen(true)
    // Open the current major's level and college and put the cursor on the current major.
    const start = current
      ? new Set([...expanded, levelKey(current.level), collegeKey(current.level, current.college)]) : expanded
    setExpanded(start)
    const rows = pickerRows(groupMajors(majors, ''), start, false)
    const index = Math.max(0, rows.findIndex((r) => r.kind === 'major' && r.major.id === value))
    setActiveKey(rows.length ? rows[(index + delta + rows.length) % rows.length].key : undefined)
  }
  const move = (delta: number) => {
    scrollToActive.current = true
    if (!open) {
      show(delta)
      return
    }
    if (navigable.length > 0) {
      const next = (activeIndex + delta + navigable.length) % navigable.length
      setActiveKey(navigable[next].key)
    }
  }
  const activate = (row: PickerRow) => {
    if (row.kind === 'major') choose(row.major.id)
    else if (!searching) toggle(row.key)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
    else if (open && !searching && active && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      scrollToActive.current = true
      if (e.key === 'ArrowRight') {
        if (active.kind !== 'major') {
          if (active.open) move(1)
          else toggle(active.key)
        }
      } else if (active.kind !== 'major' && active.open) toggle(active.key)
      else if (active.kind !== 'level') {
        const kind = active.kind === 'major' ? 'college' : 'level'
        setActiveKey(flat.slice(0, activeIndex).reverse().find((row) => row.kind === kind)?.key)
      }
    }
    else if (e.key === 'Enter' && open && active) { e.preventDefault(); activate(active) }
    else if (e.key === 'Escape' && open) { e.preventDefault(); close() }
  }

  return (
    <div className="major-picker">
      <label htmlFor={`${uid}-input`}>CCSE major</label>
      <input id={`${uid}-input`} type="text" role="combobox" autoComplete="off" spellCheck={false}
        aria-haspopup="tree" aria-expanded={open} aria-controls={open ? listId : undefined} aria-autocomplete="list"
        aria-activedescendant={activeId}
        placeholder="Search CCSE majors"
        value={open ? query : current?.name ?? ''}
        onFocus={(e) => { show(); e.currentTarget.select() }}
        onClick={() => show()}
        onChange={(e) => {
          scrollToActive.current = true
          setOpen(true)
          setQuery(e.target.value)
          setActiveKey(undefined)
        }}
        onBlur={close} onKeyDown={onKeyDown} />
      {open && (
        <div id={listId} role="tree" aria-label="CCSE majors" className="major-list">
          {flat.length === 0 && <div role="treeitem" aria-disabled="true" className="major-empty">No matching CCSE majors.</div>}
          {flat.map((r) => {
            const common = {
              id: rowId(r.key),
              onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
              onMouseMove: () => {
                if (searching && r.kind !== 'major') return
                scrollToActive.current = false
                setActiveKey(r.key)
              },
              onClick: () => activate(r),
            }
            if (r.kind === 'major') {
              return (
                <div key={r.key} {...common} role="treeitem" aria-level={3} aria-selected={r.major.id === value}
                  className={`major-option${r.key === active?.key ? ' active' : ''}`}>
                  {r.major.name}
                  {!r.major.checked && <span className="major-tag">not yet checked</span>}
                </div>
              )
            }
            return (
              <div key={r.key} {...common} role="treeitem" aria-level={r.kind === 'level' ? 1 : 2} aria-expanded={r.open}
                aria-disabled={searching || undefined}
                className={`major-${r.kind}${r.key === active?.key ? ' active' : ''}`}>
                <span className="major-caret" aria-hidden="true">{r.open ? '▾' : '▸'}</span>
                {r.name}
                <span className="major-count">{r.count}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

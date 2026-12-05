// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import type { MajorEntry } from '../data/dataset'
import { MajorPicker } from './MajorPicker'

test('arrow keys scroll the active option into view without scrolling on mouse hover', () => {
  const majors: MajorEntry[] = ['Alpha', 'Beta'].map((name) => ({
    id: name.toLowerCase(), name, college: 'Science', level: 'undergraduate', checked: true,
  }))
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const scrollIntoView = vi.fn()
  const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView')
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

  try {
    act(() => root.render(<MajorPicker majors={majors} value="alpha" onChange={vi.fn()} />))
    const input = host.querySelector('input')!
    act(() => input.focus())
    const [level, , alpha, beta] = host.querySelectorAll('[role="option"]')
    scrollIntoView.mockClear()

    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    expect(input.getAttribute('aria-activedescendant')).toBe(beta.id)
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' })
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(beta)

    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    expect(input.getAttribute('aria-activedescendant')).toBe(level.id)
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(level)

    scrollIntoView.mockClear()
    act(() => alpha.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })))
    expect(input.getAttribute('aria-activedescendant')).toBe(alpha.id)
    expect(scrollIntoView).not.toHaveBeenCalled()
  } finally {
    act(() => root.unmount())
    host.remove()
    if (originalScroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll)
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
    vi.unstubAllGlobals()
  }
})

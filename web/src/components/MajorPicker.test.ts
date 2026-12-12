// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { MajorEntry } from '../data/dataset'
import { MajorPicker } from './MajorPicker'

const majors: MajorEntry[] = [
  { id: 'bs-dsa', name: 'BS Data Science and Analytics', level: 'undergraduate', checked: true, college: 'Science' },
  { id: 'ms-dsa', name: 'MS Data Science and Analytics', level: 'graduate', checked: true, college: 'Science' },
]

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
const scrollIntoView = vi.fn()
const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView')

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  scrollIntoView.mockClear()
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  if (originalScroll) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScroll)
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  vi.unstubAllGlobals()
})

function openPicker() {
  const onChange = vi.fn()
  act(() => root.render(createElement(MajorPicker, { majors, value: 'bs-dsa', onChange })))
  const input = container.querySelector('input')!
  act(() => input.focus())
  return {
    input,
    onChange,
    type: (query: string) => act(() => {
      // Use the native setter so React sees the input event as a value change.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, query)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }),
    press: (key: string) => act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) }),
    activeText: () => document.getElementById(input.getAttribute('aria-activedescendant') ?? '')?.textContent,
  }
}

test('Enter selects the only degree matching an exact ID', () => {
  const picker = openPicker()
  picker.type('ms-dsa')
  expect(picker.activeText()).toBe(majors[1].name)
  picker.press('Enter')
  expect(picker.onChange).toHaveBeenCalledExactlyOnceWith('ms-dsa')
  expect(picker.input.getAttribute('aria-expanded')).toBe('false')
})

test('search navigation skips headings and resets as matches change', () => {
  const picker = openPicker()
  picker.type('dsa')
  expect(picker.activeText()).toBe(majors[0].name)
  picker.press('ArrowDown')
  expect(picker.activeText()).toBe(majors[1].name)
  expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' })
  expect(scrollIntoView.mock.contexts.at(-1)).toBe(
    document.getElementById(picker.input.getAttribute('aria-activedescendant') ?? ''),
  )
  picker.press('ArrowDown')
  expect(picker.activeText()).toBe(majors[0].name)
  picker.type('no matching degree')
  expect(picker.activeText()).toBeUndefined()
  picker.press('Enter')
  expect(picker.onChange).not.toHaveBeenCalled()
  picker.type('ms-dsa')
  expect(picker.activeText()).toBe(majors[1].name)
})

test('mouse hover activates a matching degree without scrolling', () => {
  const picker = openPicker()
  picker.type('dsa')
  const option = [...container.querySelectorAll('[role="treeitem"]')].find((row) => row.textContent === majors[1].name)!
  scrollIntoView.mockClear()
  act(() => option.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })))
  expect(picker.activeText()).toBe(majors[1].name)
  expect(scrollIntoView).not.toHaveBeenCalled()
})

test('Enter still expands a heading while browsing without a query', () => {
  const picker = openPicker()
  picker.press('Escape')
  picker.press('ArrowDown')
  const heading = document.getElementById(picker.input.getAttribute('aria-activedescendant') ?? '')
  expect(picker.input.getAttribute('aria-haspopup')).toBe('tree')
  expect(heading?.getAttribute('role')).toBe('treeitem')
  expect(heading?.textContent).toContain('Graduate')
  expect(scrollIntoView.mock.contexts.at(-1)).toBe(heading)
  expect(heading?.getAttribute('aria-expanded')).toBe('false')
  picker.press('Enter')
  expect(heading?.getAttribute('aria-expanded')).toBe('true')
})

// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { MajorEntry } from '../data/dataset'
import { MajorPicker } from './MajorPicker'

const majors: MajorEntry[] = [
  { id: 'bs-dsa', name: 'BS Data Science and Analytics', level: 'undergraduate', checked: true, college: 'Science' },
  { id: 'ms-dsa', name: 'MS Data Science and Analytics', level: 'graduate', checked: true, college: 'Science' },
  { id: 'bas-it', name: 'BAS Information Technology', level: 'undergraduate', checked: false, college: 'Computing' },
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

test('opens directly on the selected major in an alphabetical list with unchecked majors tagged', () => {
  const picker = openPicker()
  const list = document.getElementById(picker.input.getAttribute('aria-controls')!)!
  expect(picker.input.getAttribute('aria-haspopup')).toBe('listbox')
  expect(list.getAttribute('role')).toBe('listbox')
  const options = [...list.children]
  expect(options.map((option) => option.getAttribute('role'))).toEqual(['option', 'option', 'option'])
  expect(options[0].textContent).toContain(majors[2].name)
  expect(options[0].textContent).toContain('not yet checked')
  expect(options[1].textContent).toBe(majors[0].name)
  expect(options[2].textContent).toBe(majors[1].name)
  expect(picker.activeText()).toBe(majors[0].name)
  expect(list.querySelector('[aria-selected="true"]')).toBe(options[1])
  picker.press('ArrowUp')
  expect(picker.activeText()).toContain(majors[2].name)
  picker.press('ArrowUp')
  expect(picker.activeText()).toBe(majors[1].name)
  expect(list.querySelector('[aria-selected="true"]')).toBe(options[1])
})

test('Enter selects the only degree matching an exact ID', () => {
  const picker = openPicker()
  picker.type('ms-dsa')
  expect(picker.activeText()).toBe(majors[1].name)
  picker.press('Enter')
  expect(picker.onChange).toHaveBeenCalledExactlyOnceWith('ms-dsa')
  expect(picker.input.getAttribute('aria-expanded')).toBe('false')
})

test('search navigation wraps and resets as matches change', () => {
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
  expect(container.querySelector('[role="option"][aria-disabled="true"]')?.textContent).toBe('No matching CCSE majors.')
  picker.press('ArrowDown')
  expect(picker.activeText()).toBeUndefined()
  picker.press('Enter')
  expect(picker.onChange).not.toHaveBeenCalled()
  picker.type('ms-dsa')
  expect(picker.activeText()).toBe(majors[1].name)
})

test('hover activates a match without scrolling and click selects it', () => {
  const picker = openPicker()
  picker.type('dsa')
  const option = container.querySelector<HTMLElement>('[role="option"][aria-selected="false"]')!
  scrollIntoView.mockClear()
  act(() => option.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })))
  expect(picker.activeText()).toBe(majors[1].name)
  expect(scrollIntoView).not.toHaveBeenCalled()
  act(() => option.click())
  expect(picker.onChange).toHaveBeenCalledExactlyOnceWith('ms-dsa')
  expect(picker.input.getAttribute('aria-expanded')).toBe('false')
})

test('Escape restores the selection and ArrowDown reopens on the next major', () => {
  const picker = openPicker()
  picker.type('bas-it')
  picker.press('Escape')
  expect(picker.input.value).toBe(majors[0].name)
  expect(picker.activeText()).toBeUndefined()
  expect(container.querySelector('[role="listbox"]')).toBeNull()
  expect(picker.onChange).not.toHaveBeenCalled()
  picker.press('ArrowDown')
  expect(picker.activeText()).toBe(majors[1].name)
  picker.press('Enter')
  expect(picker.onChange).toHaveBeenCalledExactlyOnceWith('ms-dsa')
})

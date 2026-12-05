// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App'

afterEach(() => vi.unstubAllGlobals())

test('Enter and Space open a graph course and closing returns focus to it', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  window.history.replaceState(null, '', '?major=bs-cs')
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  try {
    await act(async () => root.render(createElement(App)))
    const selector = '[role="button"][data-id="CSE 1321"]'
    await vi.waitFor(() => expect(container.querySelector(selector)).not.toBeNull())
    const course = container.querySelector<HTMLElement>(selector)!
    expect(course.tabIndex).toBe(0)

    for (const key of ['Enter', ' ']) {
      await act(async () => course.focus())
      const press = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      await act(async () => { course.dispatchEvent(press) })
      expect(press.defaultPrevented).toBe(true)
      expect(course.getAttribute('aria-expanded')).toBe('true')
      const close = container.querySelector<HTMLButtonElement>(
        '[aria-label="CSE 1321 details"] [aria-label="Close details"]',
      )!
      expect(document.activeElement).toBe(close)

      await act(async () => close.click())
      expect(container.querySelector('.detail-panel')).toBeNull()
      expect(course.getAttribute('aria-expanded')).toBe('false')
      expect(document.activeElement).toBe(course)
    }
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})

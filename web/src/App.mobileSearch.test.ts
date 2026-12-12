// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import App from './App'

test('mobile search opens BS Data Science alternatives hidden from browsing', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const originalUrl = window.location.href
  window.history.replaceState(null, '', '?major=bs-dsa')
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  try {
    await act(async () => root.render(createElement(App)))
    await act(async () => vi.dynamicImportSettled())
    const alternatives = ['CSE 2300', 'STAT 3125', 'DATA 4140']
    const browseIds = () => [...container.querySelectorAll('.course-list .cl-id')].map((item) => item.textContent)
    expect(browseIds()).toContain('DATA 4030')
    for (const id of alternatives) expect(browseIds()).not.toContain(id)

    const filter = container.querySelector('select')!
    await act(async () => {
      filter.value = '0'
      filter.dispatchEvent(new Event('change', { bubbles: true }))
    })

    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    for (const id of alternatives) {
      const search = container.querySelector<HTMLInputElement>('.course-list input')!
      await act(async () => {
        setInputValue.call(search, id)
        search.dispatchEvent(new Event('input', { bubbles: true }))
      })
      expect(browseIds()).toEqual([id])

      await act(async () => container.querySelector<HTMLButtonElement>('.course-list button')!.click())
      expect(container.querySelector('.app-main h2')?.textContent).toBe(id)
      await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Close details"]')!.click())
      expect(search.value).toBe(id)
      expect(browseIds()).toEqual([id])
    }
  } finally {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState(null, '', originalUrl)
    vi.unstubAllGlobals()
  }
})

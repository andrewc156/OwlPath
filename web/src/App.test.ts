// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import App from './App'
import * as smallScreen from './components/useIsSmallScreen'
import * as majorLoad from './logic/majorLoad'
import * as major from './state/major'

test('a failed major load keeps the main landmark and offers Retry outside the announcement', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  let failLoad!: () => void
  vi.spyOn(majorLoad, 'fetchMajor').mockReturnValue(new Promise((resolve) => {
    failLoad = () => resolve({ status: 'error' })
  }))
  const reload = vi.spyOn(major, 'reloadToMajor').mockImplementation(() => {})
  const container = document.createElement('div')
  const root = createRoot(container)

  try {
    await act(async () => root.render(createElement(App)))
    const main = container.querySelector('main:not([role])')
    expect(main).not.toBeNull()
    const announcement = main!.querySelector('[role="status"]')
    expect(announcement?.textContent).toMatch(/^Loading .+…$/)

    await act(async () => failLoad())
    expect(container.querySelector('main:not([role])')).toBe(main)
    expect(main!.querySelector('[role="status"]')).toBe(announcement)
    expect(announcement?.textContent).toBe("Couldn't load this major.")
    const retry = main!.querySelector('button')
    expect(retry?.textContent).toBe('Retry')
    expect(announcement!.contains(retry)).toBe(false)
    retry!.click()
    expect(reload).toHaveBeenCalledWith('bs-cs', window, window.localStorage)
  } finally {
    act(() => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

test('mobile search opens BS Data Science alternatives hidden from browsing', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const screen = vi.spyOn(smallScreen, 'useIsSmallScreen').mockReturnValue(true)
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
      expect(browseIds()).not.toContain(id)
    }
  } finally {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState(null, '', originalUrl)
    screen.mockRestore()
    vi.unstubAllGlobals()
  }
})

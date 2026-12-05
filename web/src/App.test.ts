// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import App from './App'
import { AUTO_BUILT_TEXT } from './components/stateLabels'
import { loadMajor } from './data/dataset'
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

test('the auto-built warning stays in the main landmark as a major loads', async () => {
  const id = 'eds-curriculum-and-instruction'
  const dataset = await loadMajor(id)
  let finishLoad!: () => void
  vi.spyOn(majorLoad, 'fetchMajor').mockReturnValue(new Promise((resolve) => {
    finishLoad = () => resolve({ status: 'ready', data: dataset })
  }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const originalUrl = window.location.href
  window.history.replaceState(null, '', `?major=${id}`)
  const container = document.createElement('div')
  const root = createRoot(container)

  try {
    await act(async () => root.render(createElement(App)))
    const main = container.querySelector('main:not([role])')
    const warning = main?.querySelector('[role="note"]')
    expect(warning?.textContent).toBe(AUTO_BUILT_TEXT)
    expect(main?.querySelector('[role="status"]')?.textContent).toMatch(/^Loading /)

    await act(async () => finishLoad())
    expect(container.querySelector('main')).toBe(main)
    expect(main?.querySelector('[role="note"]')).toBe(warning)
    expect(main?.querySelector('.course-list')).not.toBeNull()
  } finally {
    act(() => root.unmount())
    window.history.replaceState(null, '', originalUrl)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

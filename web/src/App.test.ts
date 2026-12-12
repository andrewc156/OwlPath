// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { catalogFixture } from '../scripts/catalogFixture'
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
  const id = 'bs-artificial-intelligence'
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

test('document metadata tracks root, program path, legacy query, unavailable link, and major switching', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const scrollIntoView = vi.fn()
  const originalScroll = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = scrollIntoView
  const dsMap = new Map([
    ['bs-cs', await loadMajor('bs-cs')],
    ['bs-dsa', await loadMajor('bs-dsa')],
    ['bs-artificial-intelligence', await loadMajor('bs-artificial-intelligence')],
  ])
  vi.spyOn(majorLoad, 'fetchMajor').mockImplementation(async (id) => ({ status: 'ready', data: dsMap.get(id)! }))
  const originalUrl = window.location.href
  const container = document.createElement('div')
  document.body.append(container)

  const head = (selector: string, attr: 'content' | 'href') => document.head.querySelector(selector)?.getAttribute(attr)

  const renderAt = async (url: string) => {
    window.history.replaceState(null, '', url)
    const root = createRoot(container)
    await act(async () => root.render(createElement(App)))
    return root
  }

  try {
    // Root URL keeps site-level metadata and canonical URL.
    let root = await renderAt('/OwlPath/')
    expect(document.title).toBe('OwlPath — KSU CCSE Prerequisite Map')
    expect(head('link[rel="canonical"]', 'href')).toBe('https://andrewc156.github.io/OwlPath/')
    expect(head('meta[property="og:url"]', 'content')).toBe('https://andrewc156.github.io/OwlPath/')
    await act(async () => root.unmount())

    // Program path route opens the major and applies program-specific metadata.
    root = await renderAt('/OwlPath/programs/bs-dsa/')
    expect(document.title).toBe('BS Data Science and Analytics Prerequisite Map — OwlPath')
    expect(head('link[rel="canonical"]', 'href')).toBe('https://andrewc156.github.io/OwlPath/programs/bs-dsa/')
    expect(head('meta[name="description"]', 'content')).toContain('BS Data Science and Analytics')
    expect(head('meta[property="og:title"]', 'content')).toBe(document.title)
    await act(async () => root.unmount())

    // Legacy ?major= URL still works and canonicalizes to the static program route.
    root = await renderAt('/OwlPath/?major=bs-artificial-intelligence')
    expect(document.title).toBe('BS Artificial Intelligence Prerequisite Map — OwlPath')
    expect(head('link[rel="canonical"]', 'href')).toBe('https://andrewc156.github.io/OwlPath/programs/bs-artificial-intelligence/')
    expect(head('meta[name="description"]', 'content')).toContain('not yet checked')
    await act(async () => root.unmount())

    // Unavailable major links keep root metadata.
    root = await renderAt('/OwlPath/?major=ms-dsa')
    expect(container.querySelector('.major-notice')?.textContent).toContain('undergraduate CCSE majors')
    expect(document.title).toBe('OwlPath — KSU CCSE Prerequisite Map')
    expect(head('link[rel="canonical"]', 'href')).toBe('https://andrewc156.github.io/OwlPath/')

    // Switching majors updates the address bar to /programs/<id>/ and refreshes document metadata.
    const previousMajor = container.querySelector('.subtitle')?.textContent
    const picker = container.querySelector<HTMLInputElement>('input[role="combobox"]')!
    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      picker.focus()
      setInputValue.call(picker, 'BS Data Science and Analytics')
      picker.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      picker.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    })
    expect(window.location.pathname).toBe('/OwlPath/programs/bs-dsa/')
    expect(window.location.search).toBe('')
    const navigate = async (direction: 'back' | 'forward') => {
      await act(async () => {
        const restored = new Promise<void>((resolve) => window.addEventListener('popstate', () => resolve(), { once: true }))
        window.history[direction]()
        await restored
      })
    }
    await navigate('back')
    expect(container.querySelector('.subtitle')?.textContent).toBe(previousMajor)
    expect(container.querySelector('.major-notice')?.textContent).toContain('unavailable')
    await navigate('forward')
    expect(container.querySelector('.subtitle')?.textContent).toContain('BS Data Science and Analytics')
    expect(document.title).toBe('BS Data Science and Analytics Prerequisite Map — OwlPath')
    expect(head('link[rel="canonical"]', 'href')).toBe('https://andrewc156.github.io/OwlPath/programs/bs-dsa/')
    await act(async () => root.unmount())
  } finally {
    container.remove()
    Element.prototype.scrollIntoView = originalScroll
    try { window.localStorage?.clear?.() } catch { /* ignore blocked storage */ }
    window.history.replaceState(null, '', originalUrl)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

test('the app shows the listing date and links to catalog requirements for credit blocks', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  const originalUrl = window.location.href
  window.history.replaceState(null, '', '?major=bs-cs')
  const data = await loadMajor('bs-cs')
  const { creditBlocks } = catalogFixture('phd-computer-science').program
  vi.spyOn(majorLoad, 'fetchMajor').mockResolvedValue({
    status: 'ready', data: { ...data, program: { ...data.program, creditBlocks } },
  })
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(createElement(App)))
    expect(container.querySelector('.subtitle time')?.getAttribute('datetime')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const block = container.querySelector('a[href*="poid=11628"]')?.parentElement
    expect(block?.textContent).toContain('CS 9900')
    expect(block?.textContent).toContain('24-30 Credit Hours')
  } finally {
    act(() => root.unmount())
    window.history.replaceState(null, '', originalUrl)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

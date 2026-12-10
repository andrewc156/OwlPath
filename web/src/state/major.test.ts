import { expect, test } from 'vitest'
import { MAJOR_KEY, majorFromLocation, majorUrl, reloadToMajor, resolveMajor, saveMajor } from './major'

const IDS = ['bs-cs', 'bs-dsa']

function store(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init))
  return {
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => { m.delete(k) },
    setItem: (k: string, v: string) => { m.set(k, v) },
  }
}
const throwing = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } } as unknown as Storage

test('url query beats storage', () =>
  expect(resolveMajor('?major=bs-dsa', store({ [MAJOR_KEY]: 'bs-cs' }), IDS)).toEqual({ major: 'bs-dsa' }))

test('program path route beats storage', () => {
  expect(resolveMajor({ pathname: '/OwlPath/programs/bs-dsa/', search: '' }, store({ [MAJOR_KEY]: 'bs-cs' }), IDS))
    .toEqual({ major: 'bs-dsa' })
  expect(resolveMajor('/OwlPath/programs/bs-dsa', store({ [MAJOR_KEY]: 'bs-cs' }), IDS))
    .toEqual({ major: 'bs-dsa' })
  expect(resolveMajor('/programs/bs-dsa/', store({ [MAJOR_KEY]: 'bs-cs' }), IDS))
    .toEqual({ major: 'bs-dsa' })
})

test('explicit ?major= query overrides program path when both appear', () => {
  expect(resolveMajor({ pathname: '/OwlPath/programs/bs-cs/', search: '?major=bs-dsa' }, null, IDS))
    .toEqual({ major: 'bs-dsa' })
})

test('storage used when url absent', () =>
  expect(resolveMajor('', store({ [MAJOR_KEY]: 'bs-dsa' }), IDS)).toEqual({ major: 'bs-dsa' }))

test('a link outside CCSE opens the saved CCSE major when available', () => {
  expect(resolveMajor('?major=bba-accounting', store({ [MAJOR_KEY]: 'bs-dsa' }), IDS))
    .toEqual({ major: 'bs-dsa', unavailableChoice: 'link' })
  expect(resolveMajor('/OwlPath/programs/bba-accounting/', store({ [MAJOR_KEY]: 'bs-dsa' }), IDS))
    .toEqual({ major: 'bs-dsa', unavailableChoice: 'link' })
})

test('a saved major outside CCSE survives opening the default map', () => {
  const storage = store({ [MAJOR_KEY]: 'bba-accounting' })
  expect(resolveMajor('', storage, IDS)).toEqual({ major: 'bs-cs', unavailableChoice: 'saved' })
  expect(storage.getItem(MAJOR_KEY)).toBe('bba-accounting')
})

test('throwing or missing storage falls back', () => {
  expect(resolveMajor('', throwing, IDS)).toEqual({ major: 'bs-cs' })
  expect(resolveMajor('', null, IDS)).toEqual({ major: 'bs-cs' })
})

test('saveMajor persists and never throws', () => {
  const s = store()
  saveMajor(s, 'bs-dsa')
  expect(s.getItem(MAJOR_KEY)).toBe('bs-dsa')
  expect(() => saveMajor(throwing, 'bs-dsa')).not.toThrow()
})

test('majorFromLocation reads query and path routes cleanly', () => {
  expect(majorFromLocation('?major=bs-dsa')).toBe('bs-dsa')
  expect(majorFromLocation('/OwlPath/programs/bs-dsa/')).toBe('bs-dsa')
  expect(majorFromLocation('/OwlPath/programs/bs-dsa/index.html')).toBe('bs-dsa')
  expect(majorFromLocation('/OwlPath/')).toBeNull()
})

test('majorUrl builds shareable program path URLs while keeping unrelated params and dropping legacy ?major=', () => {
  expect(majorUrl('https://x/OwlPath/?a=1', 'bs-dsa')).toBe('https://x/OwlPath/programs/bs-dsa/?a=1')
  expect(majorUrl('https://x/OwlPath/?a=1&major=bs-cs', 'bs-dsa')).toBe('https://x/OwlPath/programs/bs-dsa/?a=1')
  expect(majorUrl('https://x/OwlPath/programs/bs-cs/?a=1#top', 'bs-dsa')).toBe('https://x/OwlPath/programs/bs-dsa/?a=1#top')
  expect(majorUrl('https://x/OwlPath', 'bs-dsa')).toBe('https://x/OwlPath/programs/bs-dsa/')
  expect(majorUrl('https://x/OwlPath/index.html', 'bs-dsa')).toBe('https://x/OwlPath/programs/bs-dsa/')
  expect(majorUrl('http://localhost:3000/', 'bs-dsa')).toBe('http://localhost:3000/programs/bs-dsa/')
  expect(majorUrl('http://localhost:3000/programs/bs-cs/', 'bs-dsa')).toBe('http://localhost:3000/programs/bs-dsa/')
})

test('an unknown or held major falls back to bs-cs, wherever it is in the list', () => {
  expect(resolveMajor('?major=held-x', null, ['ms-dsa', 'bs-cs'])).toEqual({ major: 'bs-cs', unavailableChoice: 'link' })
  expect(resolveMajor('', store({ [MAJOR_KEY]: 'gone' }), ['ms-dsa', 'bs-cs'])).toEqual({ major: 'bs-cs', unavailableChoice: 'saved' })
  expect(resolveMajor('', null, ['ms-dsa', 'bs-dsa'])).toEqual({ major: 'ms-dsa' })
})

// Retry after a failed load reloads the page (a deploy may have replaced the major's chunk), so the major must be
// in the URL and the saved choice first: the reload then reopens it.
function fakePage(start: string, onReload: (href: string) => void) {
  let href = start
  const calls: string[] = []
  return {
    calls,
    page: {
      location: { get href() { return href }, reload: () => { calls.push('reload'); onReload(href) } },
      history: { replaceState: (_d: unknown, _u: string, url?: string | URL | null) => { calls.push('replaceState'); href = String(url) } },
    },
  }
}

test('reloadToMajor saves the major in the URL and storage, then reloads into it', () => {
  const s = store({ [MAJOR_KEY]: 'bs-cs' })
  let reopened = ''
  const { page, calls } = fakePage('https://x/OwlPath/?a=1', (href) => {
    reopened = resolveMajor(new URL(href), s, ['bs-cs', 'ms-dsa']).major
  })
  reloadToMajor('ms-dsa', page, s)
  expect(calls).toEqual(['replaceState', 'reload'])
  expect(page.location.href).toBe('https://x/OwlPath/programs/ms-dsa/?a=1')
  expect(s.getItem(MAJOR_KEY)).toBe('ms-dsa')
  expect(reopened).toBe('ms-dsa')
})

test('reloadToMajor still reloads when storage is blocked', () => {
  const { page, calls } = fakePage('https://x/OwlPath/', () => {})
  expect(() => reloadToMajor('bs-dsa', page, throwing)).not.toThrow()
  expect(calls).toEqual(['replaceState', 'reload'])
})

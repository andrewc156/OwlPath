// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { STATUS_KEY, loadStatus, saveStatus, useStatus } from './status'

class MemoryStorage implements Storage {
  private m = new Map<string, string>()
  get length() { return this.m.size }
  clear() { this.m.clear() }
  getItem(k: string) { return this.m.get(k) ?? null }
  key(i: number) { return [...this.m.keys()][i] ?? null }
  removeItem(k: string) { this.m.delete(k) }
  setItem(k: string, v: string) { this.m.set(k, v) }
}

const throwing = {
  getItem() { throw new Error('denied') },
  setItem() { throw new Error('denied') },
} as unknown as Storage

test('round-trips through storage', () => {
  const s = new MemoryStorage()
  saveStatus(s, { 'CS 3305': 'complete', 'CSE 1321': 'in-progress' })
  expect(loadStatus(s)).toEqual({ 'CS 3305': 'complete', 'CSE 1321': 'in-progress' })
})

test('throwing storage -> empty map, save does not throw', () => {
  expect(loadStatus(throwing)).toEqual({})
  expect(() => saveStatus(throwing, { 'CS 3305': 'complete' })).not.toThrow()
})

test('corrupt JSON -> empty map', () => {
  const s = new MemoryStorage()
  s.setItem(STATUS_KEY, '{not json')
  expect(loadStatus(s)).toEqual({})
})

test('keeps progress for majors not loaded and drops malformed ids and bad values', () => {
  const s = new MemoryStorage()
  s.setItem(STATUS_KEY, JSON.stringify({ 'NURS 3000': 'complete', 'bad id': 'complete', 'CS 3305': 'nope' }))
  expect(loadStatus(s)).toEqual({ 'NURS 3000': 'complete' })
})

test('accepts ids with a letter suffix and 2-4 letter prefixes', () => {
  const s = new MemoryStorage()
  s.setItem(STATUS_KEY, JSON.stringify({ 'CSE 1321L': 'complete', 'A 1000': 'complete', 'ABCDE 1000': 'complete' }))
  expect(loadStatus(s)).toEqual({ 'CSE 1321L': 'complete' })
})

test('null storage works', () => expect(loadStatus(null)).toEqual({}))

// Status is shared across majors: the app passes the union of every major's ids.
test('keeps ids from another major', () => {
  const s = new MemoryStorage()
  s.setItem(STATUS_KEY, JSON.stringify({ 'DATA 3010': 'complete', 'CS 3305': 'complete' }))
  expect(loadStatus(s)).toEqual({ 'DATA 3010': 'complete', 'CS 3305': 'complete' })
})

test('progress saved before majors existed still loads under the same key', () => {
  expect(STATUS_KEY).toBe('owlpath:v1:2026-2027:status')
  const s = new MemoryStorage()
  s.setItem(STATUS_KEY, JSON.stringify({ 'CS 3305': 'complete', 'CSE 1321': 'in-progress' }))
  expect(loadStatus(s)).toEqual({ 'CS 3305': 'complete', 'CSE 1321': 'in-progress' })
})

test('restores passed semesters alongside older progress and drops malformed counts', () => {
  const s = new MemoryStorage()
  const progress = { 'MUAP 2101': { passedTerms: 3, inProgress: true }, 'CS 3305': 'complete' } as const
  saveStatus(s, progress)
  expect(loadStatus(s)).toEqual(progress)
  s.setItem(STATUS_KEY, JSON.stringify({ ...progress, 'CS 1000': { passedTerms: -1, inProgress: true } }))
  expect(loadStatus(s)).toEqual(progress)
})

const roots: Root[] = []

afterEach(() => {
  act(() => roots.splice(0).forEach((root) => root.unmount()))
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mountStatus(storage: Storage) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('localStorage', storage)
  let state!: ReturnType<typeof useStatus>
  function Tab() {
    state = useStatus()
    return null
  }
  const root = createRoot(document.createElement('div'))
  roots.push(root)
  act(() => root.render(createElement(Tab)))
  return () => state
}

function notifyStorageChange(storage: Storage, newValue: string) {
  const event = Object.assign(new Event('storage'), { key: STATUS_KEY, storageArea: storage, newValue })
  act(() => window.dispatchEvent(event))
}

test('two tabs with stale state persist both edits before receiving storage events', async () => {
  const storage = new MemoryStorage()
  saveStatus(storage, { 'DATA 3010': 'in-progress' })
  let queue = Promise.resolve()
  const request = vi.fn((_name: string, write: () => void) => {
    queue = queue.then(write)
    return queue
  })
  vi.spyOn(window, 'navigator', 'get').mockReturnValue({ locks: { request } } as unknown as Navigator)
  const firstTab = mountStatus(storage)
  const secondTab = mountStatus(storage)

  await act(async () => {
    firstTab()[1]('CSE 1321', 'complete')
    secondTab()[1]('CSE 1321L', 'complete')
    expect(loadStatus(storage)).toEqual({ 'DATA 3010': 'in-progress' })
    await queue
  })

  expect(request.mock.calls.map(([name]) => name)).toEqual([STATUS_KEY, STATUS_KEY])
  const latest = { 'DATA 3010': 'in-progress', 'CSE 1321': 'complete', 'CSE 1321L': 'complete' }
  expect(loadStatus(storage)).toEqual(latest)
  expect(secondTab()[0]).toEqual(latest)

  notifyStorageChange(storage, '{"CSE 1321":"complete"}')
  expect(firstTab()[0]).toEqual(latest)

  await act(async () => {
    firstTab()[1]('CSE 1321', 'not-taken')
    await queue
  })
  expect(loadStatus(storage)).toEqual({ 'DATA 3010': 'in-progress', 'CSE 1321L': 'complete' })

  await act(async () => {
    secondTab()[2]()
    await queue
  })
  expect(request).toHaveBeenLastCalledWith(STATUS_KEY, expect.any(Function))
  expect(storage.getItem(STATUS_KEY)).toBe('{}')
  notifyStorageChange(storage, '{}')
  expect(firstTab()[0]).toEqual({})
})

test('progress and reset still work in memory when storage writes fail', () => {
  vi.spyOn(window, 'navigator', 'get').mockReturnValue({} as Navigator)
  const tab = mountStatus(throwing)
  act(() => {
    tab()[1]('CSE 1321', 'complete')
    tab()[1]('CSE 1321L', 'in-progress')
  })
  expect(tab()[0]).toEqual({ 'CSE 1321': 'complete', 'CSE 1321L': 'in-progress' })
  act(() => tab()[2]())
  expect(tab()[0]).toEqual({})
})

test('keeps valid grades and discards malformed grades without losing progress', () => {
  const storage = new MemoryStorage()
  const progress = { passedTerms: 1, inProgress: false }
  storage.setItem(STATUS_KEY, JSON.stringify({
    'CSE 1322': { ...progress, grade: 'A' }, 'CSE 1322L': { ...progress, grade: 'bogus' },
  }))
  expect(loadStatus(storage)).toEqual({ 'CSE 1322': { ...progress, grade: 'A' }, 'CSE 1322L': progress })
})

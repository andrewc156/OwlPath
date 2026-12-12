import { useCallback, useEffect, useState } from 'react'
import { currentStatus, type CourseProgress, type Status, type StatusMap } from '../logic/eligibility'

export const STATUS_KEY = 'owlpath:v1:2026-2027:status'

const VALID: ReadonlySet<string> = new Set<Status>(['not-taken', 'in-progress', 'complete'])

// Progress is shared across majors and a major's data may not be loaded, so any well-formed course id is kept.
const COURSE_ID = /^[A-Z]{2,4} \d{4}[A-Z]?$/

/** Never throws; malformed ids and invalid values are dropped. */
export function loadStatus(storage: Storage | null): StatusMap {
  try {
    const raw = storage?.getItem(STATUS_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const out: StatusMap = {}
    for (const [id, value] of Object.entries(parsed)) {
      if (!COURSE_ID.test(id)) continue
      if (value && typeof value === 'object' && Number.isSafeInteger(value.passedTerms)
          && value.passedTerms >= 0 && typeof value.inProgress === 'boolean') {
        if (value.passedTerms > 0 || value.inProgress) {
          out[id] = { passedTerms: value.passedTerms, inProgress: value.inProgress }
          if (value.passedTerms && typeof value.grade === 'string' && /^[ABCD]$/.test(value.grade)) {
            out[id].grade = value.grade
          }
        }
      } else if (typeof value === 'string' && VALID.has(value)) out[id] = value as Status
    }
    return out
  } catch {
    return {}
  }
}

/** Never throws. */
export function saveStatus(storage: Storage | null, status: StatusMap): boolean {
  if (!storage) return false
  try {
    storage.setItem(STATUS_KEY, JSON.stringify(status))
    return true
  } catch {
    return false
  }
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function useStatus(): [StatusMap, (id: string, s: CourseProgress) => void, () => void] {
  const [status, setStatusMap] = useState<StatusMap>(() => loadStatus(browserStorage()))

  useEffect(() => {
    const storage = browserStorage()
    if (!storage) return
    const sync = (event: StorageEvent) => {
      if (event.storageArea === storage && (event.key === STATUS_KEY || event.key === null)) {
        // A queued event can be older than a write this tab already completed.
        setStatusMap(loadStatus(storage))
      }
    }
    window.addEventListener('storage', sync)
    setStatusMap(loadStatus(storage))
    return () => window.removeEventListener('storage', sync)
  }, [])

  const updateStatus = useCallback((update: (latest: StatusMap) => StatusMap) => {
    const write = () => {
      const storage = browserStorage()
      const next = update(loadStatus(storage))
      if (saveStatus(storage, next)) setStatusMap(next)
      else setStatusMap(update)
    }

    // Serialize read-modify-write with other tabs, including a reset.
    const locks = window.navigator.locks
    if (locks) void locks.request(STATUS_KEY, write).catch(write)
    else write()
  }, [])

  const setStatus = useCallback((id: string, s: CourseProgress) => {
    updateStatus((latest) => {
      const next = { ...latest }
      if (currentStatus(s) === 'not-taken') delete next[id]
      else next[id] = s
      return next
    })
  }, [updateStatus])
  const reset = useCallback(() => updateStatus(() => ({})), [updateStatus])
  return [status, setStatus, reset]
}

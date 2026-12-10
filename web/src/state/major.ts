import { defaultMajor } from '../logic/majorLoad'
import { PROGRAM_PATH_PREFIX, SITE_BASE, majorFromPath, normalizeBase } from '../seo'

// Which major's map is shown: URL (?major= or /programs/<id>/), then the remembered choice, then bs-cs (or the first major).
export const MAJOR_KEY = 'owlpath:v1:major'

export type MajorLocation = string | { pathname: string; search: string }
export type ResolvedMajor = { major: string; unavailableChoice?: 'link' | 'saved' }

function parseLocation(location: MajorLocation): { pathname: string; search: string } {
  if (typeof location !== 'string') return { pathname: location.pathname, search: location.search }
  if (!location || location.startsWith('?')) return { pathname: '', search: location }
  try {
    const url = new URL(location, 'https://owlpath.local')
    return { pathname: url.pathname, search: url.search }
  } catch {
    return { pathname: '', search: '' }
  }
}

/** Reads the requested major id from `?major=` or `/programs/<id>/`. */
export function majorFromLocation(location: MajorLocation, base = SITE_BASE): string | null {
  const { pathname, search } = parseLocation(location)
  const fromQuery = new URLSearchParams(search).get('major')
  if (fromQuery) return fromQuery
  return majorFromPath(pathname, base)
}

/** Unknown ids fall through to the next source. Tell the student when a different map opens. */
export function resolveMajor(location: MajorLocation, storage: Storage | null, ids: string[], base = SITE_BASE): ResolvedMajor {
  const fromUrl = majorFromLocation(location, base)
  if (fromUrl && ids.includes(fromUrl)) return { major: fromUrl }
  let stored: string | null = null
  try {
    stored = storage?.getItem(MAJOR_KEY) ?? null
  } catch {
    // Storage blocked: fall back.
  }
  const major = stored && ids.includes(stored) ? stored : defaultMajor(ids)
  if (fromUrl) return { major, unavailableChoice: 'link' }
  if (stored && stored !== major) return { major, unavailableChoice: 'saved' }
  return { major }
}

/** Never throws. */
export function saveMajor(storage: Storage | null, id: string): void {
  try {
    storage?.setItem(MAJOR_KEY, id)
  } catch {
    // Storage full or blocked: the choice just won't persist.
  }
}

function basePrefixFor(pathname: string, base?: string): string {
  if (base !== undefined) return normalizeBase(base)
  const siteBase = normalizeBase(SITE_BASE)
  if (pathname.startsWith(siteBase) || `${pathname}/` === siteBase) return siteBase
  const programMarker = `/${PROGRAM_PATH_PREFIX}`
  const markerIndex = pathname.indexOf(programMarker)
  if (markerIndex !== -1) return normalizeBase(pathname.slice(0, markerIndex + 1))
  const withoutIndex = pathname.endsWith('/index.html') ? pathname.slice(0, -'index.html'.length) : pathname
  return normalizeBase(withoutIndex)
}

/** Builds a shareable program URL (`/OwlPath/programs/<id>/`), keeping unrelated query params and dropping legacy `?major=`. */
export function majorUrl(href: string, id: string, base?: string): string {
  const url = new URL(href)
  url.pathname = `${basePrefixFor(url.pathname, base)}${PROGRAM_PATH_PREFIX}${encodeURIComponent(id)}/`
  url.searchParams.delete('major')
  return url.toString()
}

/** The parts of `window` a reload needs. */
export type PageControls = {
  location: { readonly href: string; reload(): void }
  history: { replaceState(data: unknown, unused: string, url?: string | URL | null): void }
}

/**
 * Retry after a major failed to load. Each major's data file is hashed, so after a deploy an old tab's file is
 * gone: only a reload brings the new index and file names. The major goes into the URL and the saved choice
 * first, so the reload reopens it. Progress is untouched (it lives under its own key). Never throws.
 */
export function reloadToMajor(id: string, page: PageControls, storage: Storage | null): void {
  saveMajor(storage, id)
  page.history.replaceState(null, '', majorUrl(page.location.href, id))
  page.location.reload()
}

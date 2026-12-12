import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AutoBuiltNote } from './components/AutoBuiltNote'
import { CourseList } from './components/CourseList'
import { DetailPanel } from './components/DetailPanel'
import { Filters } from './components/Filters'
import { Footer } from './components/Footer'
import { buildGraph } from './logic/graph'
import { MajorPicker } from './components/MajorPicker'
import { ResetButton } from './components/ResetButton'
import { useIsSmallScreen } from './components/useIsSmallScreen'
import { loadIndex } from './data/dataset'
import type { NDataset } from './data/types'
import { choicesForCourse, hiddenCourses } from './logic/choices'
import { nodeState, type CourseProgress, type StatusMap } from './logic/eligibility'
import { filterSet, highlightSets } from './logic/highlight'
import { fetchMajor, type LoadState } from './logic/majorLoad'
import { switchMajor, type MajorState } from './logic/controls'
import type { ViewCtx } from './logic/view'
import { SITE_BASE, buildSiteUrl, programMeta, siteMeta } from './seo'
import { applyDocumentMeta } from './state/head'
import { majorFromLocation, majorUrl, reloadToMajor, resolveMajor, saveMajor, type ResolvedMajor } from './state/major'
import { useStatus } from './state/status'

// The first load carries only the list of majors; a major's data loads when it's picked, and each
// graph and layout is built the first time it's shown.
const GraphView = lazy(() => import('./components/GraphView'))
const majors = loadIndex()
const majorIds = majors.map((m) => m.id)

function browserStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function resolveAppBase(envOrigin?: string): string {
  if (envOrigin) return import.meta.env.BASE_URL
  return import.meta.env.BASE_URL && import.meta.env.BASE_URL !== '/' ? import.meta.env.BASE_URL : SITE_BASE
}

export default function App() {
  const main = useRef<HTMLElement>(null)
  const [status, setStatus, resetStatus] = useStatus()
  const [view, setView] = useState<MajorState & ResolvedMajor & { programInUrl: boolean }>(() => {
    const base = resolveAppBase()
    const requested = majorFromLocation(window.location, base)
    return {
      ...resolveMajor(window.location, browserStorage(), majorIds, base),
      programInUrl: Boolean(requested && majorIds.includes(requested)),
      selected: null, filter: null, focus: null,
    }
  })
  const entry = majors.find((m) => m.id === view.major) ?? majors[0]
  // The result is tagged with the major it answers, so a stale or pending one reads as loading.
  const [result, setResult] = useState<{ key: string; state: LoadState } | null>(null)
  const load: LoadState = result?.key === entry.id ? result.state : { status: 'loading' }

  useEffect(() => {
    let current = true
    fetchMajor(entry.id).then((state) => { if (current) setResult({ key: entry.id, state }) })
    return () => { current = false }
  }, [entry.id])

  const [availability, setAvailability] = useState('')
  useEffect(() => {
    function restore(event: PopStateEvent) {
      const base = resolveAppBase()
      const requested = majorFromLocation(window.location, base)
      const validLink = Boolean(requested && majorIds.includes(requested))
      const resolved = !validLink && majorIds.includes(event.state?.major)
        ? { major: event.state.major, unavailableChoice: event.state.unavailableChoice }
        : resolveMajor(window.location, browserStorage(), majorIds, base)
      saveMajor(browserStorage(), resolved.major)
      setAvailability('')
      setView((v) => ({ ...switchMajor(v, resolved.major), ...resolved,
        programInUrl: validLink }))
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  const changeMajor = (id: string) => {
    if (id === view.major && !view.unavailableChoice) return
    saveMajor(browserStorage(), id)
    setAvailability('')
    window.history.replaceState({ ...window.history.state, major: view.major, unavailableChoice: view.unavailableChoice }, '')
    window.history.pushState({ major: id }, '', majorUrl(window.location.href, id))
    setView((v) => ({ ...switchMajor(v, id), programInUrl: true }))
  }
  const retryMajor = () => {
    if (view.unavailableChoice) window.location.reload()
    else reloadToMajor(entry.id, window, browserStorage())
  }
  const setSelected = (id: string | null) => setView((v) => ({ ...v, selected: id }))
  const setFilter = (i: number | null) => setView((v) => ({ ...v, filter: i }))
  const selectFromSearch = (id: string) =>
    setView((v) => ({ ...v, selected: id, focus: { id, seq: (v.focus?.seq ?? 0) + 1 } }))

  const dataset = load.status === 'ready' && load.data.program.id === entry.id ? load.data : null
  const catalogYear = dataset?.catalogYear

  useEffect(() => {
    const envOrigin = typeof import.meta.env.VITE_SITE_ORIGIN === 'string' && import.meta.env.VITE_SITE_ORIGIN
      ? import.meta.env.VITE_SITE_ORIGIN : undefined
    const siteUrl = buildSiteUrl(envOrigin, resolveAppBase(envOrigin))
    const meta = view.programInUrl
      ? programMeta({ id: entry.id, name: entry.name, checked: entry.checked, catalogYear }, siteUrl)
      : siteMeta(siteUrl)
    applyDocumentMeta(document, meta)
  }, [view.programInUrl, entry.id, entry.name, entry.checked, catalogYear])

  return (
    <div className="app">
      <header className="app-header">
        <h1>OwlPath</h1>
        <MajorPicker majors={majors} value={entry.id} onChange={changeMajor} />
        {dataset && (
          <>
            <span className="subtitle">
              {dataset.program.name} · {dataset.catalogYear} catalog
              {entry.listingsRetrieved && <> · Listings retrieved <time dateTime={entry.listingsRetrieved}>{entry.listingsRetrieved}</time></>}
              {entry.checked && entry.reviewedOn && <> · Reviewed <time dateTime={entry.reviewedOn}>{entry.reviewedOn}</time></>}
            </span>
            <Filters options={dataset.program.filters} courses={dataset.courses} filter={view.filter}
              availability={availability} onAvailability={(value) => { setSelected(null); setAvailability(value) }}
              onFilter={setFilter} onSelect={selectFromSearch} />
          </>
        )}
        <ResetButton disabled={Object.keys(status).length === 0} onReset={resetStatus} />
      </header>
      <main className="app-content" ref={main} tabIndex={-1}>
        {view.unavailableChoice && (
          <p className="major-notice" role="status">
            {view.unavailableChoice === 'link' ? 'The major in this link' : 'Your saved major'} is unavailable.
            OwlPath currently covers undergraduate CCSE majors. Showing {entry.name}.
          </p>
        )}
        <AutoBuiltNote checked={entry.checked} />
        {dataset?.program.creditBlocks?.map(({ label, courses, url }) => (
          <p className="major-notice" key={label}>
            <strong>{label}</strong> · {courses.join(', ')} · <a href={url} target="_blank" rel="noopener">Catalog requirements ↗</a>
          </p>
        ))}
        {dataset ? (
          <LoadedMajor availability={availability} dataset={dataset} view={view} status={status} setStatus={setStatus}
            setSelected={setSelected} selectFromSearch={selectFromSearch} main={main} />
        ) : (
          <div className="app-main load-state">
            <p>
              <span role="status">{load.status === 'error' ? "Couldn't load this major." : `Loading ${entry.name}…`}</span>
              {load.status === 'error' && (
                <>{' '}<button type="button" onClick={retryMajor}>Retry</button></>
              )}
            </p>
          </div>
        )}
      </main>
      <Footer />
    </div>
  )
}

type LoadedProps = {
  availability: string
  main: RefObject<HTMLElement | null>
  dataset: NDataset
  view: MajorState
  status: StatusMap
  setStatus: (id: string, s: CourseProgress) => void
  setSelected: (id: string | null) => void
  selectFromSearch: (id: string) => void
}

function LoadedMajor({ availability, main, dataset, view, status, setStatus, setSelected, selectFromSearch }: LoadedProps) {
  const graph = useMemo(() => buildGraph(dataset.courses), [dataset])
  const small = useIsSmallScreen()
  const graphActivation = useRef<{ courseId: string; trigger: HTMLElement; focusPanel: boolean } | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const titles = useMemo(() => Object.fromEntries(dataset.courses.map((c) => [c.id, c.title])), [dataset])

  const filterOption = view.filter === null ? undefined : dataset.program.filters[view.filter]
  const group = useMemo(
    () => (filterOption ? filterSet(graph, dataset.courses, filterOption.groups) : null),
    [graph, dataset, filterOption],
  )
  const states = useMemo(
    () => Object.fromEntries(dataset.courses.map((c) => [c.id, nodeState(c, status)])),
    [dataset, status],
  )
  const visible = useMemo(() => availability
    ? new Set(Object.keys(states).filter((id) => states[id] === availability && (!group || group.has(id))))
    : group, [availability, group, states])
  const selectedCourse = view.selected ? dataset.byId.get(view.selected) : undefined
  const highlight = useMemo(() => selectedCourse ? highlightSets(graph, selectedCourse.id) : null,
    [graph, selectedCourse])
  const hidden = useMemo(
    () => hiddenCourses(dataset.lessCommon, dataset.choices, status, selectedCourse?.id ?? null, highlight?.ancestors),
    [dataset, status, selectedCourse, highlight],
  )
  useLayoutEffect(() => {
    const activation = graphActivation.current
    if (!activation) return
    if (!selectedCourse) {
      graphActivation.current = null
      // An uncommon course can disappear from the graph when its details close.
      const returnTarget = activation.trigger.isConnected && !hidden.has(activation.courseId)
        ? activation.trigger : main.current
      returnTarget?.focus()
    } else if (activation.focusPanel) {
      activation.focusPanel = false
      closeButton.current?.focus()
    }
  }, [hidden, main, selectedCourse, view])
  const ctx: ViewCtx = useMemo(
    () => ({
      highlight,
      filter: visible, states, choices: dataset.choices, hidden, titles,
    }),
    [highlight, visible, states, dataset, hidden, titles],
  )

  const panel = selectedCourse && (
    <DetailPanel requiredTerms={dataset.requiredTerms.get(selectedCourse.id)} course={selectedCourse} choices={choicesForCourse(dataset.choices, selectedCourse.id)}
      lessCommon={dataset.lessCommon} onSelectCourse={selectFromSearch}
      status={status} onStatus={setStatus} closeButtonRef={closeButton} onClose={() => setSelected(null)} />
  )

  return (
    <div className="app-main">
      {small ? (
        <>
          <CourseList concealed={Boolean(panel)} courses={dataset.courses} states={states} visible={visible} hidden={hidden}
            onSelect={setSelected} />
          {panel}
        </>
      ) : (
        <>
          <Suspense fallback={<p role="status">Loading map…</p>}>
            <GraphView key={dataset.program.id} dataset={dataset} graph={graph} ctx={ctx} focus={view.focus}
              onSelect={(id, trigger) => {
                graphActivation.current = { courseId: id, trigger, focusPanel: true }
                setSelected(id)
              }} onClear={() => {
                graphActivation.current = null
                setSelected(null)
              }} />
          </Suspense>
          {panel}
        </>
      )}
    </div>
  )
}

/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, normalizePath, type Plugin } from 'vite'
import {
  CATALOG_YEAR,
  SITE_BASE,
  SITE_ORIGIN,
  applyPageMeta,
  buildRobotsTxt,
  buildSiteUrl,
  buildSitemapXml,
  majorFromPath,
  normalizeBase,
  programMeta,
  renderProgramNoscript,
  renderSiteNoscript,
  siteMeta,
} from './src/seo.ts'

const CCSE_COLLEGE = 'College of Computing and Software Engineering'
const DATA_DIR = new URL('../data/2026-2027/', import.meta.url)
const INDEX_PATH = fileURLToPath(new URL('majors.json', DATA_DIR))

type CatalogMajor = {
  id: string
  name: string
  level: 'undergraduate' | 'graduate'
  checked: boolean
  college: string
}

type ProgramSeoEntry = CatalogMajor & { catalogYear: string }

function readCcseMajors(): CatalogMajor[] {
  const catalog: CatalogMajor[] = existsSync(INDEX_PATH)
    ? JSON.parse(readFileSync(INDEX_PATH, 'utf8')) : []
  return catalog.filter((major) => major.college === CCSE_COLLEGE)
}

function readProgramCatalogYear(id: string): string {
  const coursePath = fileURLToPath(new URL(`${id}/courses.json`, DATA_DIR))
  if (!existsSync(coursePath)) return CATALOG_YEAR
  try {
    const parsed = JSON.parse(readFileSync(coursePath, 'utf8')) as { catalogYear?: unknown }
    return typeof parsed.catalogYear === 'string' && parsed.catalogYear ? parsed.catalogYear : CATALOG_YEAR
  } catch {
    return CATALOG_YEAR
  }
}

function readCcseSeoEntries(): ProgramSeoEntry[] {
  return readCcseMajors().map((major) => ({ ...major, catalogYear: readProgramCatalogYear(major.id) }))
}

// Generate only the lazy imports the site offers. A wildcard import would ship
// course maps for every college, even if the picker hid most of them.
function ccseMajors(): Plugin {
  const moduleId = 'virtual:owlpath-majors'
  return {
    name: 'owlpath-majors',
    resolveId(id) {
      if (id === moduleId) return '\0' + moduleId
    },
    load(id) {
      if (id !== '\0' + moduleId) return
      this.addWatchFile(INDEX_PATH)
      const majors = readCcseMajors()
      if (!majors.length && this.environment.config.command === 'build' && !process.env.VITE_ALLOW_SAMPLE) {
        this.error('OwlPath: no CCSE majors in the catalog index')
      }
      const dates = new Map<string, string>()
      for (const level of new Set(majors.map((m) => m.level))) {
        const file = fileURLToPath(new URL(`catalog/${level}/programs.json`, DATA_DIR))
        this.addWatchFile(file)
        if (existsSync(file)) dates.set(level, JSON.parse(readFileSync(file, 'utf8')).listingsRetrieved)
      }
      const entries = majors.map((major) => {
        const spec = fileURLToPath(new URL(`${major.id}/program.json`, DATA_DIR))
        this.addWatchFile(spec)
        const reviewedOn = major.checked && existsSync(spec) ? JSON.parse(readFileSync(spec, 'utf8')).reviewedOn : undefined
        const entry = { ...major, listingsRetrieved: dates.get(major.level), reviewedOn }
        const path = normalizePath(fileURLToPath(new URL(`${major.id}/courses.json`, DATA_DIR)))
        return `{ ...${JSON.stringify(entry)}, load: () => import(${JSON.stringify(path)}).then(m => m.default) }`
      })
      return `export default [${entries.join(',\n')}]`
    },
  }
}

// Emit static HTML entry pages per CCSE program alongside robots.txt and sitemap.xml so
// search crawlers and social link unfurlers see program-specific metadata on static hosting.
function seoPages(): Plugin {
  let base = SITE_BASE
  let siteUrl = buildSiteUrl(process.env.VITE_SITE_ORIGIN || SITE_ORIGIN, base)

  return {
    name: 'owlpath-seo-pages',
    enforce: 'post',
    configResolved(config) {
      base = normalizeBase(config.base)
      siteUrl = buildSiteUrl(process.env.VITE_SITE_ORIGIN || SITE_ORIGIN, base)
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.server || !ctx.originalUrl) return html
        const url = new URL(ctx.originalUrl, 'https://owlpath.local')
        const requested = url.searchParams.get('major') || majorFromPath(url.pathname, base)
        if (!requested) return applyPageMeta(html, siteMeta(siteUrl))
        const major = readCcseSeoEntries().find((m) => m.id === requested)
        return applyPageMeta(html, major ? programMeta(major, siteUrl) : siteMeta(siteUrl))
      },
    },
    generateBundle(_options, bundle) {
      const indexAsset = bundle['index.html']
      if (!indexAsset || indexAsset.type !== 'asset') return
      const template = typeof indexAsset.source === 'string'
        ? indexAsset.source
        : new TextDecoder().decode(indexAsset.source)

      const programs = readCcseSeoEntries()
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

      indexAsset.source = applyPageMeta(
        template,
        siteMeta(siteUrl),
        renderSiteNoscript(programs, base),
      )

      for (const program of programs) {
        this.emitFile({
          type: 'asset',
          fileName: `programs/${program.id}/index.html`,
          source: applyPageMeta(
            template,
            programMeta(program, siteUrl),
            renderProgramNoscript(program, base),
          ),
        })
      }

      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: buildRobotsTxt(siteUrl),
      })

      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: buildSitemapXml(programs, siteUrl),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ccseMajors(), seoPages()],
  base: '/OwlPath/',
  // The app imports the dataset from ../data at the repo root.
  server: { fs: { allow: ['..'] } },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
})

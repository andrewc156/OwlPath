import { readFileSync } from 'node:fs'
import { build } from 'vite'
import { expect, test } from 'vitest'
import { escapeHtml, programMeta, siteMeta } from '../src/seo'

type CatalogEntry = { id: string; name: string; checked: boolean; college: string }

test('the production build emits SEO metadata, per-program share pages, robots.txt, and sitemap.xml', async () => {
  const catalog: CatalogEntry[] = JSON.parse(readFileSync(
    new URL('../../data/2026-2027/majors.json', import.meta.url), 'utf8'))
  const ccse = catalog
    .filter((m) => m.college === 'College of Computing and Software Engineering')
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const nonCcse = catalog.filter((m) => m.college !== 'College of Computing and Software Engineering')
  expect(ccse.length).toBeGreaterThan(0)
  expect(nonCcse.length).toBeGreaterThan(0)

  const result = await build({ logLevel: 'silent', build: { write: false } })
  if (!('output' in result)) throw new Error('Expected a single app build')

  const assets = new Map<string, string>()
  for (const item of result.output) {
    if (item.type !== 'asset') continue
    assets.set(
      item.fileName,
      typeof item.source === 'string' ? item.source : new TextDecoder().decode(item.source),
    )
  }

  // Root index.html carries site-level metadata and crawlable links to CCSE programs.
  const rootHtml = assets.get('index.html')
  expect(rootHtml).toBeDefined()
  const rootMeta = siteMeta()
  expect(rootHtml).toContain(`<title>${escapeHtml(rootMeta.title)}</title>`)
  expect(rootHtml).toContain(`<meta name="description" content="${escapeHtml(rootMeta.description)}" />`)
  expect(rootHtml).toContain(`<link rel="canonical" href="${escapeHtml(rootMeta.canonicalUrl)}" />`)
  expect(rootHtml).toContain(`<meta property="og:title" content="${escapeHtml(rootMeta.ogTitle)}" />`)
  expect(rootHtml).toContain(`<meta property="og:url" content="${escapeHtml(rootMeta.ogUrl)}" />`)
  expect(rootHtml).toContain('<meta name="twitter:card" content="summary" />')

  const scriptTag = rootHtml!.match(/<script\b[^>]*src="\/OwlPath\/assets\/[^"]+"[^>]*><\/script>/)?.[0]
  const styleTag = rootHtml!.match(/<link\b[^>]*href="\/OwlPath\/assets\/[^"]+\.css"[^>]*>/)?.[0]
  expect(scriptTag).toBeDefined()
  expect(styleTag).toBeDefined()

  // One generated HTML page per CCSE program, and none for excluded colleges.
  const programPages = [...assets.keys()].filter((name) => name.startsWith('programs/')).sort()
  expect(programPages).toEqual(ccse.map((m) => `programs/${m.id}/index.html`))

  for (const major of ccse) {
    expect(rootHtml).toContain(`href="/OwlPath/programs/${major.id}/"`)

    const html = assets.get(`programs/${major.id}/index.html`)!
    const meta = programMeta(major)
    expect(html, major.id).toContain(`<title>${escapeHtml(meta.title)}</title>`)
    expect(html, major.id).toContain(`<meta name="description" content="${escapeHtml(meta.description)}" />`)
    expect(html, major.id).toContain(`<link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />`)
    expect(html, major.id).toContain(`<meta property="og:title" content="${escapeHtml(meta.ogTitle)}" />`)
    expect(html, major.id).toContain(`<meta property="og:description" content="${escapeHtml(meta.ogDescription)}" />`)
    expect(html, major.id).toContain(`<meta property="og:url" content="${escapeHtml(meta.ogUrl)}" />`)
    expect(html, major.id).toContain(`<meta name="twitter:title" content="${escapeHtml(meta.twitterTitle)}" />`)
    expect(html, major.id).toContain(`<meta name="twitter:description" content="${escapeHtml(meta.twitterDescription)}" />`)
    expect(html, major.id).toContain(scriptTag!)
    expect(html, major.id).toContain(styleTag!)
    expect(html, major.id).toContain('<link rel="icon" type="image/svg+xml" href="/OwlPath/favicon.svg" />')
    expect(html, major.id).toContain('href="/OwlPath/"')
    if (major.checked) expect(meta.description).not.toContain('not yet checked')
    else expect(meta.description).toContain('not yet checked')
  }

  for (const excluded of nonCcse.slice(0, 10)) {
    expect(assets.has(`programs/${excluded.id}/index.html`)).toBe(false)
    expect(rootHtml).not.toContain(`/programs/${excluded.id}/`)
  }

  // robots.txt points crawlers at the sitemap.
  const robots = assets.get('robots.txt')
  expect(robots).toBe('User-agent: *\nAllow: /\n\nSitemap: https://andrewc156.github.io/OwlPath/sitemap.xml\n')

  // sitemap.xml lists the root and every CCSE program page, with no query URLs or duplicates.
  const sitemap = assets.get('sitemap.xml')
  expect(sitemap).toBeDefined()
  expect(sitemap).toContain('<?xml version="1.0" encoding="UTF-8"?>')
  expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
  const locs = [...sitemap!.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  expect(locs).toEqual([
    'https://andrewc156.github.io/OwlPath/',
    ...ccse.map((m) => `https://andrewc156.github.io/OwlPath/programs/${m.id}/`),
  ])
  expect(new Set(locs).size).toBe(locs.length)
  for (const loc of locs) expect(loc).not.toContain('?')
}, 30_000)

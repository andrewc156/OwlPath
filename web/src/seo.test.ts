import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import {
  applyPageMeta,
  buildRobotsTxt,
  buildSiteUrl,
  buildSitemapXml,
  escapeHtml,
  majorFromPath,
  normalizeBase,
  programMeta,
  programPathname,
  programUrl,
  renderProgramNoscript,
  renderSiteNoscript,
  siteMeta,
} from './seo'

test('siteMeta describes undergraduate CCSE maps with canonical production URLs', () => {
  const meta = siteMeta()
  expect(meta.title).toBe('OwlPath — KSU CCSE Prerequisite Map')
  expect(meta.description).toContain('undergraduate CCSE')
  expect(meta.description.length).toBeGreaterThanOrEqual(80)
  expect(meta.description.length).toBeLessThanOrEqual(160)
  expect(meta.canonicalUrl).toBe('https://andrewc156.github.io/OwlPath/')
  expect(meta.ogType).toBe('website')
  expect(meta.ogSiteName).toBe('OwlPath')
  expect(meta.ogTitle).toBe(meta.title)
  expect(meta.ogDescription).toBe(meta.description)
  expect(meta.ogUrl).toBe(meta.canonicalUrl)
  expect(meta.twitterCard).toBe('summary')
  expect(meta.twitterTitle).toBe(meta.title)
  expect(meta.twitterDescription).toBe(meta.description)
})

test('programMeta builds program-specific share metadata for checked and auto-built programs', () => {
  const checked = programMeta({ id: 'bs-cs', name: 'BS Computer Science', checked: true, catalogYear: '2026-2027' })
  expect(checked.title).toBe('BS Computer Science Prerequisite Map — OwlPath')
  expect(checked.description).toContain('BS Computer Science')
  expect(checked.description).toContain('2026-2027')
  expect(checked.description).not.toContain('not yet checked')
  expect(checked.canonicalUrl).toBe('https://andrewc156.github.io/OwlPath/programs/bs-cs/')
  expect(checked.ogUrl).toBe(checked.canonicalUrl)
  expect(checked.ogTitle).toBe(checked.title)
  expect(checked.twitterDescription).toBe(checked.description)

  const autoBuilt = programMeta({ id: 'ms-cybersecurity', name: 'MS Cybersecurity', checked: false })
  expect(autoBuilt.title).toBe('MS Cybersecurity Prerequisite Map — OwlPath')
  expect(autoBuilt.description).toContain('MS Cybersecurity')
  expect(autoBuilt.description).toContain('not yet checked')
  expect(autoBuilt.canonicalUrl).toBe('https://andrewc156.github.io/OwlPath/programs/ms-cybersecurity/')
})

test('majorFromPath parses program routes and rejects unrelated paths', () => {
  expect(majorFromPath('/OwlPath/programs/bs-cs/')).toBe('bs-cs')
  expect(majorFromPath('/OwlPath/programs/bs-cs')).toBe('bs-cs')
  expect(majorFromPath('/OwlPath/programs/bs-cs/index.html')).toBe('bs-cs')
  expect(majorFromPath('/programs/bs-dsa/')).toBe('bs-dsa')
  expect(majorFromPath('/custom/programs/ms-dsa/', '/custom/')).toBe('ms-dsa')
  expect(majorFromPath('/OwlPath/')).toBeNull()
  expect(majorFromPath('/OwlPath/programs/')).toBeNull()
  expect(majorFromPath('/OwlPath/programs/index.html')).toBeNull()
  expect(majorFromPath('/OwlPath/programs/bs-cs/extra')).toBeNull()
  expect(majorFromPath('/other/programs/bs-cs/')).toBeNull()
  expect(majorFromPath('/OwlPath/programs/%E0%A4%A/')).toBeNull()
})

test('URL normalization helpers format bases and program URLs cleanly', () => {
  expect(normalizeBase('/OwlPath')).toBe('/OwlPath/')
  expect(normalizeBase('OwlPath')).toBe('/OwlPath/')
  expect(normalizeBase('/')).toBe('/')
  expect(buildSiteUrl('https://example.com/', '/sub')).toBe('https://example.com/sub/')
  expect(programPathname('bs-cs', '/OwlPath/')).toBe('/OwlPath/programs/bs-cs/')
  expect(programUrl('bs-cs', 'https://example.com/sub')).toBe('https://example.com/sub/programs/bs-cs/')
})

test('applyPageMeta replaces managed head tags without duplicating and escapes special characters', () => {
  const template = [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="UTF-8" />',
    '    <link rel="icon" type="image/svg+xml" href="/OwlPath/favicon.svg" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '    <title>Old</title>',
    '    <meta name="description" content="Old desc" />',
    '    <link rel="canonical" href="https://old.example/" />',
    '    <meta property="og:title" content="Old OG" />',
    '    <meta name="twitter:card" content="summary" />',
    '    <script type="module" src="/OwlPath/assets/index.js"></script>',
    '  </head>',
    '  <body>',
    '    <div id="root"></div>',
    '  </body>',
    '</html>',
  ].join('\n')

  const meta = programMeta({ id: 'bs-test', name: 'BS <AI> & "Data"', checked: true })
  const out = applyPageMeta(template, meta, renderProgramNoscript({ id: 'bs-test', name: 'BS <AI> & "Data"', checked: true }))

  expect(out.match(/<title>/g)).toHaveLength(1)
  expect(out.match(/name="description"/g)).toHaveLength(1)
  expect(out.match(/rel="canonical"/g)).toHaveLength(1)
  expect(out.match(/property="og:title"/g)).toHaveLength(1)
  expect(out.match(/name="twitter:card"/g)).toHaveLength(1)
  expect(out).toContain('<script type="module" src="/OwlPath/assets/index.js"></script>')
  expect(out).toContain('<link rel="icon" type="image/svg+xml" href="/OwlPath/favicon.svg" />')
  expect(out).toContain(escapeHtml('BS <AI> & "Data"'))
  expect(out).toContain('<noscript>')
  expect(out).toContain('href="/OwlPath/"')
})

test('renderSiteNoscript lists program links in deterministic order', () => {
  const html = renderSiteNoscript([
    { id: 'ms-dsa', name: 'MS Data Science and Analytics' },
    { id: 'bs-cs', name: 'BS Computer Science' },
  ])
  expect(html.indexOf('/OwlPath/programs/bs-cs/')).toBeLessThan(html.indexOf('/OwlPath/programs/ms-dsa/'))
})

test('buildRobotsTxt and buildSitemapXml produce valid crawl discovery files', () => {
  const robots = buildRobotsTxt()
  expect(robots).toBe('User-agent: *\nAllow: /\n\nSitemap: https://andrewc156.github.io/OwlPath/sitemap.xml\n')

  const xml = buildSitemapXml([{ id: 'ms-dsa' }, { id: 'bs-cs' }])
  expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
  expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
  expect(xml).toContain('<loc>https://andrewc156.github.io/OwlPath/</loc>')
  expect(xml).toContain('<loc>https://andrewc156.github.io/OwlPath/programs/bs-cs/</loc>')
  expect(xml).toContain('<loc>https://andrewc156.github.io/OwlPath/programs/ms-dsa/</loc>')
  expect(xml.indexOf('/programs/bs-cs/')).toBeLessThan(xml.indexOf('/programs/ms-dsa/'))
})

test('web/index.html matches siteMeta defaults', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const meta = siteMeta()
  expect(html).toContain(`<title>${escapeHtml(meta.title)}</title>`)
  expect(html).toContain(`<meta name="description" content="${escapeHtml(meta.description)}" />`)
  expect(html).toContain(`<link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />`)
  expect(html).toContain(`<meta property="og:title" content="${escapeHtml(meta.ogTitle)}" />`)
  expect(html).toContain(`<meta property="og:description" content="${escapeHtml(meta.ogDescription)}" />`)
  expect(html).toContain(`<meta property="og:url" content="${escapeHtml(meta.ogUrl)}" />`)
  expect(html).toContain(`<meta name="twitter:card" content="${escapeHtml(meta.twitterCard)}" />`)
})

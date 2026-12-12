// Shared SEO metadata, canonical URL, and static HTML/sitemap helpers.
// Kept free of DOM and Node APIs so both Vite build plugins and the browser app share one source of truth.

export const SITE_ORIGIN = 'https://andrewc156.github.io'
export const SITE_BASE = '/OwlPath/'
export const CATALOG_YEAR = '2026-2027'
export const PROGRAM_PATH_PREFIX = 'programs/'

export type ProgramMetaInput = {
  id: string
  name: string
  checked: boolean
  catalogYear?: string
}

export type PageMeta = {
  title: string
  description: string
  canonicalUrl: string
  ogType: 'website'
  ogSiteName: string
  ogTitle: string
  ogDescription: string
  ogUrl: string
  twitterCard: 'summary'
  twitterTitle: string
  twitterDescription: string
}

const SITE_NAME = 'OwlPath'
const SITE_TITLE = 'OwlPath — KSU CCSE Prerequisite Map'
const SITE_DESCRIPTION =
  'Explore course prerequisites for undergraduate CCSE majors at Kennesaw State University. Track your progress and see which courses you can take next.'

/** Ensures a URL base path begins and ends with `/`. */
export function normalizeBase(base = SITE_BASE): string {
  const trimmed = base.trim()
  if (!trimmed || trimmed === '/') return '/'
  const withLead = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return withLead.endsWith('/') ? withLead : `${withLead}/`
}

/** Joins an origin and base path into a canonical site root URL ending with `/`. */
export function buildSiteUrl(origin = SITE_ORIGIN, base = SITE_BASE): string {
  const cleanOrigin = origin.replace(/\/+$/, '')
  return `${cleanOrigin}${normalizeBase(base)}`
}

export function normalizeSiteUrl(siteUrl = buildSiteUrl()): string {
  return siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`
}

export function programPathname(id: string, base = SITE_BASE): string {
  return `${normalizeBase(base)}${PROGRAM_PATH_PREFIX}${encodeURIComponent(id)}/`
}

export function programUrl(id: string, siteUrl = buildSiteUrl()): string {
  return `${normalizeSiteUrl(siteUrl)}${PROGRAM_PATH_PREFIX}${encodeURIComponent(id)}/`
}

/**
 * Extracts a program id from `/OwlPath/programs/<id>/` (with or without trailing slash or `index.html`).
 * Also accepts root-relative `/programs/<id>/` so local tests and custom bases resolve cleanly.
 */
export function majorFromPath(pathname: string, base = SITE_BASE): string | null {
  const normBase = normalizeBase(base)
  let rel: string | null = null
  if (pathname.startsWith(normBase)) {
    rel = pathname.slice(normBase.length)
  } else if (pathname.startsWith(`/${PROGRAM_PATH_PREFIX}`)) {
    rel = pathname.slice(1)
  }
  if (!rel) return null
  const match = rel.match(/^programs\/([^/?#]+?)(?:\/(?:index\.html)?)?$/)
  if (!match || match[1] === 'index.html') return null
  try {
    const decoded = decodeURIComponent(match[1])
    return decoded || null
  } catch {
    return null
  }
}

export function siteMeta(siteUrl = buildSiteUrl()): PageMeta {
  const url = normalizeSiteUrl(siteUrl)
  return {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    canonicalUrl: url,
    ogType: 'website',
    ogSiteName: SITE_NAME,
    ogTitle: SITE_TITLE,
    ogDescription: SITE_DESCRIPTION,
    ogUrl: url,
    twitterCard: 'summary',
    twitterTitle: SITE_TITLE,
    twitterDescription: SITE_DESCRIPTION,
  }
}

export function programMeta(program: ProgramMetaInput, siteUrl = buildSiteUrl()): PageMeta {
  const year = program.catalogYear ?? CATALOG_YEAR
  const title = `${program.name} Prerequisite Map — ${SITE_NAME}`
  const description = program.checked
    ? `Interactive prerequisite map for KSU's ${program.name} (${year} catalog). Explore course prerequisites, track progress, and see what unlocks next.`
    : `Auto-built prerequisite map for KSU's ${program.name} (${year} catalog, not yet checked). Explore prerequisites and confirm with the catalog.`
  const url = programUrl(program.id, siteUrl)
  return {
    title,
    description,
    canonicalUrl: url,
    ogType: 'website',
    ogSiteName: SITE_NAME,
    ogTitle: title,
    ogDescription: description,
    ogUrl: url,
    twitterCard: 'summary',
    twitterTitle: title,
    twitterDescription: description,
  }
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function renderHeadMeta(meta: PageMeta): string {
  const e = escapeHtml
  return [
    `    <title>${e(meta.title)}</title>`,
    `    <meta name="description" content="${e(meta.description)}" />`,
    `    <link rel="canonical" href="${e(meta.canonicalUrl)}" />`,
    `    <meta property="og:type" content="${e(meta.ogType)}" />`,
    `    <meta property="og:site_name" content="${e(meta.ogSiteName)}" />`,
    `    <meta property="og:title" content="${e(meta.ogTitle)}" />`,
    `    <meta property="og:description" content="${e(meta.ogDescription)}" />`,
    `    <meta property="og:url" content="${e(meta.ogUrl)}" />`,
    `    <meta name="twitter:card" content="${e(meta.twitterCard)}" />`,
    `    <meta name="twitter:title" content="${e(meta.twitterTitle)}" />`,
    `    <meta name="twitter:description" content="${e(meta.twitterDescription)}" />`,
  ].join('\n')
}

const MANAGED_HEAD_TAGS: RegExp[] = [
  /(?:^[ \t]*)?<title>[\s\S]*?<\/title>(?:[ \t]*\r?\n)?/gim,
  /(?:^[ \t]*)?<meta\b[^>]*\bname=["']description["'][^>]*\/?>(?:[ \t]*\r?\n)?/gim,
  /(?:^[ \t]*)?<link\b[^>]*\brel=["']canonical["'][^>]*\/?>(?:[ \t]*\r?\n)?/gim,
  /(?:^[ \t]*)?<meta\b[^>]*\bproperty=["']og:[^"']+["'][^>]*\/?>(?:[ \t]*\r?\n)?/gim,
  /(?:^[ \t]*)?<meta\b[^>]*\bname=["']twitter:[^"']+["'][^>]*\/?>(?:[ \t]*\r?\n)?/gim,
]

/** Replaces managed SEO/share tags in an HTML document and optionally injects a `<noscript>` block. */
export function applyPageMeta(html: string, meta: PageMeta, noscriptHtml?: string): string {
  let out = html
  for (const pattern of MANAGED_HEAD_TAGS) out = out.replace(pattern, '')

  const headTags = `${renderHeadMeta(meta)}\n`
  const viewportMatch = out.match(/^[ \t]*<meta\b[^>]*\bname=["']viewport["'][^>]*\/?>[ \t]*\r?\n?/im)
  if (viewportMatch && viewportMatch.index !== undefined) {
    const insertAt = viewportMatch.index + viewportMatch[0].length
    out = out.slice(0, insertAt) + headTags + out.slice(insertAt)
  } else {
    out = out.replace(/<\/head>/i, `${headTags}  </head>`)
  }

  if (noscriptHtml !== undefined) {
    out = out.replace(/(?:^[ \t]*)?<noscript>[\s\S]*?<\/noscript>(?:[ \t]*\r?\n)?/gim, '')
    if (noscriptHtml) {
      out = out.replace(/([ \t]*)<\/body>/i, `${noscriptHtml}\n$1</body>`)
    }
  }
  return out
}

export function renderSiteNoscript(programs: Pick<ProgramMetaInput, 'id' | 'name'>[], base = SITE_BASE): string {
  const sorted = [...programs].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  if (sorted.length === 0) {
    return [
      '    <noscript>',
      `      <p>${escapeHtml(SITE_DESCRIPTION)} Enable JavaScript to explore the interactive map.</p>`,
      '    </noscript>',
    ].join('\n')
  }
  const items = sorted
    .map((p) => `        <li><a href="${escapeHtml(programPathname(p.id, base))}">${escapeHtml(p.name)}</a></li>`)
    .join('\n')
  return [
    '    <noscript>',
    `      <p>${escapeHtml(SITE_DESCRIPTION)} Enable JavaScript to explore the interactive map, or choose a program below.</p>`,
    '      <ul>',
    items,
    '      </ul>',
    '    </noscript>',
  ].join('\n')
}

export function renderProgramNoscript(program: ProgramMetaInput, base = SITE_BASE): string {
  const meta = programMeta(program)
  const rootHref = escapeHtml(normalizeBase(base))
  return [
    '    <noscript>',
    `      <p>${escapeHtml(meta.description)} Enable JavaScript to view the interactive prerequisite map, or <a href="${rootHref}">browse undergraduate CCSE programs</a>.</p>`,
    '    </noscript>',
  ].join('\n')
}

export function buildRobotsTxt(siteUrl = buildSiteUrl()): string {
  const sitemapUrl = `${normalizeSiteUrl(siteUrl)}sitemap.xml`
  return `User-agent: *\nAllow: /\n\nSitemap: ${sitemapUrl}\n`
}

export function buildSitemapXml(programs: Pick<ProgramMetaInput, 'id'>[], siteUrl = buildSiteUrl()): string {
  const rootUrl = normalizeSiteUrl(siteUrl)
  const urls = [
    rootUrl,
    ...[...programs]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((p) => programUrl(p.id, rootUrl)),
  ]
  const entries = urls.map((u) => `  <url>\n    <loc>${escapeHtml(u)}</loc>\n  </url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`
}

import type { PageMeta } from '../seo'

function upsertMeta(doc: Document, attr: 'name' | 'property', key: string, content: string): void {
  let el = doc.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = doc.createElement('meta')
    el.setAttribute(attr, key)
    doc.head.append(el)
  }
  el.setAttribute('content', content)
}

function upsertCanonical(doc: Document, href: string): void {
  let el = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = doc.createElement('link')
    el.setAttribute('rel', 'canonical')
    doc.head.append(el)
  }
  el.setAttribute('href', href)
}

/** Keeps the live document head synchronized with the active page or program metadata. */
export function applyDocumentMeta(doc: Document, meta: PageMeta): void {
  doc.title = meta.title
  upsertMeta(doc, 'name', 'description', meta.description)
  upsertCanonical(doc, meta.canonicalUrl)
  upsertMeta(doc, 'property', 'og:type', meta.ogType)
  upsertMeta(doc, 'property', 'og:site_name', meta.ogSiteName)
  upsertMeta(doc, 'property', 'og:title', meta.ogTitle)
  upsertMeta(doc, 'property', 'og:description', meta.ogDescription)
  upsertMeta(doc, 'property', 'og:url', meta.ogUrl)
  upsertMeta(doc, 'name', 'twitter:card', meta.twitterCard)
  upsertMeta(doc, 'name', 'twitter:title', meta.twitterTitle)
  upsertMeta(doc, 'name', 'twitter:description', meta.twitterDescription)
}

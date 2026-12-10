// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { programMeta, siteMeta } from '../seo'
import { applyDocumentMeta } from './head'

test('applyDocumentMeta creates and updates head metadata without duplicating tags', () => {
  const doc = document.implementation.createHTMLDocument('Initial')

  const root = siteMeta()
  applyDocumentMeta(doc, root)
  expect(doc.title).toBe(root.title)
  expect(doc.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(root.description)
  expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(root.canonicalUrl)
  expect(doc.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(root.ogTitle)
  expect(doc.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(root.ogUrl)
  expect(doc.head.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary')

  const program = programMeta({ id: 'bs-dsa', name: 'BS Data Science and Analytics', checked: true })
  applyDocumentMeta(doc, program)
  expect(doc.title).toBe(program.title)
  expect(doc.head.querySelectorAll('meta[name="description"]')).toHaveLength(1)
  expect(doc.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(program.description)
  expect(doc.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
  expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(program.canonicalUrl)
  expect(doc.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1)
  expect(doc.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(program.ogTitle)
  expect(doc.head.querySelectorAll('meta[property="og:url"]')).toHaveLength(1)
  expect(doc.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(program.ogUrl)
  expect(doc.head.querySelectorAll('meta[name="twitter:description"]')).toHaveLength(1)
  expect(doc.head.querySelector('meta[name="twitter:description"]')?.getAttribute('content')).toBe(program.twitterDescription)
})

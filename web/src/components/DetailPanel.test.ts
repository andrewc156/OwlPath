// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { loadMajor } from '../data/dataset'
import { DetailPanel } from './DetailPanel'

test.each([
  ['bs-interdisciplinary-studies', 'ISD 4497'],
  ['bsed-secondary-education', 'MAED 4424'],
])('the %s panel shows a fallback and catalog link for %s', async (major, id) => {
  const dataset = await loadMajor(major)
  const course = dataset.byId.get(id)!
  const html = renderToStaticMarkup(createElement(DetailPanel, {
    course: { ...course, description: '' },
    choices: [],
    lessCommon: dataset.lessCommon,
    onSelectCourse() {}, onClose() {}, onStatus() {}, status: {},
  }))
  const panel = new DOMParser().parseFromString(html, 'text/html')

  expect(panel.body.textContent).toContain('No catalog description available.')
  expect(panel.querySelector('a')?.getAttribute('href')).toBe(course.catalogUrl)
})

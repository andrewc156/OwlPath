// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { catalogFixture } from '../../scripts/catalogFixture'
import type { NCourse, NLeaf } from '../data/types'
import type { StatusMap } from '../logic/eligibility'
import { sample } from '../logic/testSample'
import { DetailPanel } from './DetailPanel'

function corequisiteItems(course: NCourse, status: StatusMap) {
  const html = renderToStaticMarkup(createElement(DetailPanel, {
    course, status, choices: [], lessCommon: new Set<string>(),
    onSelectCourse() {}, onClose() {}, onStatus() {},
  }))
  const panel = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(panel.querySelectorAll('.coreq-list li'), (item) => item.textContent)
}

test('CHEM 1211 has one math corequisite group satisfied by any tracked option', () => {
  const course = catalogFixture('bs-chemistry').byId.get('CHEM 1211')!
  const options = 'MATH 1111 or MATH 1113 or MATH 1190 or MATH 1179 (outside program) or MATH 2202'
  expect(corequisiteItems(course, {})).toEqual([`○ ${options} (unverified)`])
  expect(corequisiteItems(course, { 'MATH 1113': 'in-progress' })).toEqual([`✓ ${options} (met)`])
  expect(corequisiteItems(course, { 'MATH 2202': 'complete' })).toEqual([`✓ ${options} (met)`])
  expect(corequisiteItems(course, { 'MATH 1179': 'complete' })).toEqual([`✓ ${options} (met)`])
})

test('a required lab and a math alternative group have independent statuses', () => {
  const course = sample.courses.find((c) => c.id === 'CSE 1322')!
  expect(corequisiteItems(course, { 'MATH 1190': 'complete' })).toEqual([
    '○ CSE 1322L (take with)',
    '✓ MATH 1113 or MATH 1190 or MATH 1179 (outside program) (met)',
  ])
})

test('a corequisite option made of two courses requires both courses', () => {
  const leaf = (id: string): NLeaf => ({ kind: 'course', id, minGrade: 'C' })
  const course: NCourse = { ...sample.courses[0], coreqs: { kind: 'or', children: [
    { kind: 'and', children: [leaf('MATH 1113'), leaf('MATH 1190')] },
    leaf('MATH 2202'),
  ] } }
  const options = '(MATH 1113 and MATH 1190) or MATH 2202'
  expect(corequisiteItems(course, { 'MATH 1113': 'complete' })).toEqual([`○ ${options} (unverified)`])
  expect(corequisiteItems(course, { 'MATH 1113': 'complete', 'MATH 1190': 'in-progress' }))
    .toEqual([`✓ ${options} (met)`])
})

test.each([
  ['bs-interdisciplinary-studies', 'ISD 4497'],
  ['bsed-secondary-education', 'MAED 4424'],
])('the %s panel shows a fallback and catalog link for %s', (major, id) => {
  const dataset = catalogFixture(major)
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

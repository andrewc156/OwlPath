// @vitest-environment jsdom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { loadMajor } from '../data/dataset'
import { choicesForCourse } from '../logic/choices'
import { DetailPanel } from './DetailPanel'

test.each(['ARED', 'ECE'])('the %s practicum panel keeps each clinical sequence together', async (field) => {
  const dataset = await loadMajor('mat-teaching')
  const id = `${field} 6660`
  const html = renderToStaticMarkup(createElement(DetailPanel, {
    course: dataset.byId.get(id)!,
    choices: choicesForCourse(dataset.choices, id),
    lessCommon: dataset.lessCommon,
    onSelectCourse() {}, onClose() {}, onStatus() {}, status: {},
  }))
  const panel = new DOMParser().parseFromString(html, 'text/html')
  const options = [...panel.querySelectorAll('.choice-note li')].map((item) => item.textContent)
  expect(options[0]).toBe(`${field} 6650 and ${field} 6660`)
  expect(options).toContain('ARED 6650 and ARED 6660')
  expect(options).toContain('ECE 6650 and ECE 6660')
})

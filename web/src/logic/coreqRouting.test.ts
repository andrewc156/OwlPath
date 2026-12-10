import { expect, test } from 'vitest'
import bsCs from '../../../data/2026-2027/bs-cs/courses.json'
import { normalize } from '../data/normalize'
import type { Dataset } from '../data/types'
import { hiddenCourses } from './choices'
import { highlightSets } from './highlight'
import { COURSE_SIZE, JUNCTION_SIZE, type Point } from './layout'
import { programView } from './programView'
import { toFlow } from './view'

const dataset = normalize(bsCs as Dataset)
const { graph, layout } = programView(dataset)

test.each([
  ['CS 3502', 'CS 4504'],
  ['CSE 1321', 'CSE 1321L'],
  ['CSE 1321L', 'CSE 1321'],
  ['MATH 1113', 'CSE 1322'],
  ['MATH 2202', 'CSE 1322'],
])('the selected corequisite path from %s to %s clears every node', (source, target) => {
  const { nodes, edges } = toFlow(graph, layout, {
    highlight: highlightSets(graph, target), filter: null, states: {}, choices: dataset.choices,
    hidden: hiddenCourses(dataset.lessCommon, dataset.choices, {}, target), titles: {},
  })
  const edge = edges.find((e) => e.id === `coreq:${source}->${target}`)
  expect(edge?.type).toBe('routed')
  expect(edge?.style?.strokeDasharray).toBe('6 4')

  const start = layout.positions.get(source)!
  const end = layout.positions.get(target)!
  const points = [
    { x: start.x + COURSE_SIZE.width, y: start.y + COURSE_SIZE.height / 2 },
    ...(edge!.data!.points as Point[]),
    { x: end.x, y: end.y + COURSE_SIZE.height / 2 },
  ]
  // The routed SVG's level-ended cubic stays within the box between each pair of points.
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const collisions = nodes.filter(({ type, position: { x, y } }) => {
      const { width, height } = type === 'course' ? COURSE_SIZE : JUNCTION_SIZE
      return Math.min(a.x, b.x) < x + width && Math.max(a.x, b.x) > x
        && Math.min(a.y, b.y) < y + height && Math.max(a.y, b.y) > y
    })
    expect(collisions.map((node) => node.id)).toEqual([])
  }
})

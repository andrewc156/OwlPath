import { ReactFlow } from '@xyflow/react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import bsCs from '../../../data/2026-2027/bs-cs/courses.json'
import { normalize } from '../data/normalize'
import type { Dataset } from '../data/types'
import { buildGraph } from '../logic/graph'
import { toFlow } from '../logic/view'
import { JunctionNode } from './JunctionNode'

test.each(['MATH 2202', 'MATH 3260'])('%s shows the outside course pair as one alternative', (id) => {
  const graph = buildGraph(normalize(bsCs as Dataset).courses)
  const { nodes } = toFlow(graph, { positions: new Map(), routes: new Map() }, {
    highlight: null, filter: null, states: {}, choices: [], hidden: new Set(), titles: {},
  })
  const junction = nodes.find((node) => node.id === `j:${id}:r`)!
  const html = renderToStaticMarkup(createElement(ReactFlow, {
    nodes: [{ ...junction, width: 48, height: 28 }],
    nodeTypes: { junction: JunctionNode },
  }))

  expect(html).toContain('title="Any one of these, or (MATH 1179 (outside program) and MATH 1189 (outside program))"')
  expect(html).toContain('class="junction-ext">+1</span>')
})

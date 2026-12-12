import type { NDataset } from '../data/types'
import { shownPartners } from './choices'
import { buildGraph, type Graph } from './graph'
import { layoutGraph, type Layout } from './layout'

export type ProgramView = { graph: Graph; layout: Layout }

const cache = new Map<string, ProgramView>()

/** Graph and layout for one major, built the first time it's shown, then reused. */
export function programView(ds: NDataset, existingGraph?: Graph): ProgramView {
  let view = cache.get(ds.program.id)
  if (!view) {
    const graph = existingGraph ?? buildGraph(ds.courses)
    view = { graph, layout: layoutGraph(graph, shownPartners(ds.lessCommon, ds.choices)) }
    cache.set(ds.program.id, view)
  }
  return view
}

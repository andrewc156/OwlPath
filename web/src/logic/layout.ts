import { graphlib, layout } from '@dagrejs/dagre'
import type { Graph } from './graph'

export type Point = { x: number; y: number }
export type Positions = Map<string, Point>
/**
 * Bend points for each edge, keyed `source->target`, without the two end points: straight out of the
 * source's column, through the gaps, and straight into the target's column.
 */
export type Routes = Map<string, Point[]>
export type Layout = { positions: Positions; routes: Routes }

export const COURSE_SIZE = { width: 160, height: 56 }
export const JUNCTION_SIZE = { width: 44, height: 20 }

export const routeKey = (source: string, target: string) => `${source}->${target}`

type Column = { x: number; halfWidth: number; occupied: { top: number; bottom: number }[] }

/** Route between the right source handle and left target handle after dagre has placed the nodes. */
function coreqRoute(source: Point, target: Point, columns: Column[], from: Column, to: Column): Point[] {
  // The gutters are inside dagre's 120px rank gaps. They leave room to turn back around a column
  // when the target is beside or to the left of the source.
  const start = { x: from.x + from.halfWidth + 24, y: source.y }
  const end = { x: to.x - to.halfWidth - 24, y: target.y }
  const forward = start.x < end.x
  const crossed = columns.filter(({ x }) => x > Math.min(start.x, end.x) && x < Math.max(start.x, end.x))
  if (!forward) crossed.reverse()

  const points = [start]
  for (const col of crossed) {
    const fraction = (col.x - start.x) / (end.x - start.x)
    const desired = start.y + fraction * (end.y - start.y)
    // Use the closest clear height to the direct line. The 8px clearance on each side fits
    // inside the 24px minimum vertical separation of two nodes in a rank.
    const block = col.occupied.find(({ top, bottom }) => top < desired && desired < bottom)
    let y = desired
    if (block) y = desired - block.top < block.bottom - desired ? block.top : block.bottom
    const half = forward ? col.halfWidth : -col.halfWidth
    points.push({ x: col.x - half, y }, { x: col.x + half, y })
  }
  return [...points, end]
}

/**
 * Left-to-right dagre layout over prereq edges only; coreqs would add cycles. Positions are top-left corners.
 * Prerequisite routes keep dagre's bend points, which pass through the gaps between courses, so an edge drawn through them
 * never crosses a course it doesn't connect to.
 * `rankLike` maps a course to one it should sit beside (a less common option to its usual one): it gets that
 * course's incoming edges too, so it lands in the same column instead of drifting to the far left.
 */
export function layoutGraph(graph: Graph, rankLike: Map<string, string> = new Map()): Layout {
  const g = new graphlib.Graph()
  g.setGraph({ rankdir: 'LR', nodesep: 24, ranksep: 120 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const n of graph.nodes) g.setNode(n.id, n.kind === 'course' ? { ...COURSE_SIZE } : { ...JUNCTION_SIZE })
  for (const e of graph.edges) if (e.kind === 'prereq') g.setEdge(e.source, e.target)
  for (const [id, partner] of rankLike) {
    for (const e of graph.edges) {
      if (e.kind === 'prereq' && e.target === partner && e.source !== id && !g.hasEdge(e.source, id)) g.setEdge(e.source, id)
    }
  }
  layout(g)

  const positions: Positions = new Map()
  for (const n of graph.nodes) {
    const { x, y, width, height } = g.node(n.id)
    positions.set(n.id, { x: x - width / 2, y: y - height / 2 })
  }
  // Nodes in one rank share a centre x. A junction is narrower than the courses beside it, so an edge that
  // bent right at the junction could clip a course above or below it: leave and enter at the column's edge.
  const byX = new Map<number, Column>()
  for (const n of graph.nodes) {
    const { x, y, width, height } = g.node(n.id)
    const key = Math.round(x)
    const col: Column = byX.get(key) ?? { x, halfWidth: 0, occupied: [] }
    col.halfWidth = Math.max(col.halfWidth, width / 2)
    col.occupied.push({ top: y - height / 2 - 8, bottom: y + height / 2 + 8 })
    byX.set(key, col)
  }
  const column = (x: number) => byX.get(Math.round(x))
  const columns = [...byX.values()].sort((a, b) => a.x - b.x)
  const routes: Routes = new Map()
  for (const e of graph.edges) {
    const s = g.node(e.source), t = g.node(e.target)
    // If both relationships share endpoints, the prereq route already clears the nodes.
    if (e.kind === 'coreq' && !g.hasEdge(e.source, e.target)) {
      routes.set(routeKey(e.source, e.target), coreqRoute(s, t, columns, column(s.x)!, column(t.x)!))
      continue
    }
    const bends: Point[] = (g.edge(e.source, e.target)?.points ?? []).slice(1, -1)
    // A bend inside a column of nodes (a dagre dummy node) becomes a straight run across that column at the
    // height dagre kept free, so the edge only changes height in the gaps between columns, where no node is.
    // Bends in a gap are dropped: the gap is empty, and one curve across it is smoother than two.
    const across = bends.flatMap(({ x, y }) => {
      const half = column(x)?.halfWidth
      return half === undefined ? [] : [{ x: x - half, y }, { x: x + half, y }]
    })
    routes.set(routeKey(e.source, e.target), [
      { x: s.x + column(s.x)!.halfWidth, y: s.y },
      ...across,
      { x: t.x - column(t.x)!.halfWidth, y: t.y },
    ])
  }
  return { positions, routes }
}

/**
 * SVG path through every point in order. Each step is a cubic that leaves and arrives level, so it stays
 * inside the box between its two points and never cuts a corner into a neighbouring node.
 */
export function smoothPath(points: Point[]): string {
  const f = (n: number) => Math.round(n * 100) / 100
  if (points.length === 0) return ''
  let [prev] = points
  let d = `M${f(prev.x)},${f(prev.y)}`
  for (const p of points.slice(1)) {
    if (p.x === prev.x && p.y === prev.y) continue
    const mid = (prev.x + p.x) / 2
    d += p.x === prev.x || p.y === prev.y
      ? `L${f(p.x)},${f(p.y)}`
      : `C${f(mid)},${f(prev.y)} ${f(mid)},${f(p.y)} ${f(p.x)},${f(p.y)}`
    prev = p
  }
  return d
}

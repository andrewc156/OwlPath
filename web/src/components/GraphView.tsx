import { Background, Controls, ReactFlow, useReactFlow, type EdgeTypes, type NodeTypes } from '@xyflow/react'
import { useEffect, useMemo } from 'react'
import type { Graph } from '../logic/graph'
import type { Layout } from '../logic/layout'
import { toFlow, type ViewCtx } from '../logic/view'
import { CourseNode } from './CourseNode'
import { JunctionNode } from './JunctionNode'
import { RoutedEdge } from './RoutedEdge'

const nodeTypes: NodeTypes = { course: CourseNode, junction: JunctionNode }
const edgeTypes: EdgeTypes = { routed: RoutedEdge }

/** A request to bring a course into view; seq changes on every request, even for the same course. */
export type FocusRequest = { id: string; seq: number }

type Props = {
  graph: Graph; layout: Layout; ctx: ViewCtx; focus: FocusRequest | null
  onSelect: (courseId: string, trigger: HTMLElement) => void
  onClear: () => void
}

function FocusOn({ focus }: { focus: FocusRequest | null }) {
  const { fitView } = useReactFlow()
  useEffect(() => {
    if (focus) void fitView({ nodes: [{ id: focus.id }], maxZoom: 1.2, duration: 300 })
  }, [focus, fitView])
  return null
}

export function GraphView({ graph, layout, ctx, focus, onSelect, onClear }: Props) {
  const { nodes, edges } = useMemo(() => toFlow(graph, layout, ctx), [graph, layout, ctx])
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      ariaLabelConfig={{ 'node.a11yDescription.default': 'Press Enter or Space to open course details.' }}
      onKeyDownCapture={(event) => {
        const { key, target } = event
        if ((key !== 'Enter' && key !== ' ') || !(target instanceof HTMLElement) ||
            !target.matches('.react-flow__node-course')) return
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) target.click()
      }}
      onNodeClick={(event, node) => {
        if (node.type === 'course' && event.currentTarget instanceof HTMLElement) {
          onSelect(node.id, event.currentTarget)
        }
      }}
      onPaneClick={onClear}
      fitView
      minZoom={0.2}
      proOptions={{ hideAttribution: false }}
    >
      <Background />
      <Controls showInteractive={false} />
      <FocusOn focus={focus} />
    </ReactFlow>
  )
}

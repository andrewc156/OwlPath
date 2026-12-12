import { Background, Controls, Panel, ReactFlow, useReactFlow, type EdgeTypes, type NodeTypes } from '@xyflow/react'
import { useEffect, useMemo } from 'react'
import type { Graph } from '../logic/graph'
import type { NDataset } from '../data/types'
import { programView } from '../logic/programView'
import { STATE_LABEL } from './stateLabels'
import { toFlow, type ViewCtx } from '../logic/view'
import { CourseNode } from './CourseNode'
import { JunctionNode } from './JunctionNode'
import { RoutedEdge } from './RoutedEdge'

const nodeTypes: NodeTypes = { course: CourseNode, junction: JunctionNode }
const edgeTypes: EdgeTypes = { routed: RoutedEdge }

/** A request to bring a course into view; seq changes on every request, even for the same course. */
export type FocusRequest = { id: string; seq: number }

type Props = {
  dataset: NDataset; graph: Graph; ctx: ViewCtx; focus: FocusRequest | null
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

export default function GraphView({ dataset, graph, ctx, focus, onSelect, onClear }: Props) {
  const { layout } = programView(dataset, graph)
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
      minZoom={0.01}
      fitViewOptions={{ minZoom: 0.2 }}
      proOptions={{ hideAttribution: false }}
    >
      <Background />
      <Controls showInteractive={false} fitViewOptions={{ minZoom: 0.01 }} />
      <Panel position="top-right">
        <details className="map-key">
          <summary>Map legend</summary>
          <p>Arrows point from prerequisites to courses they unlock. Select a course to see
            <strong className="before"> prerequisites</strong> and <strong className="after">later courses</strong>.</p>
          <p>AND requires every branch. OR requires one. Dashed lines show corequisites.
            Dotted borders mark program alternatives.</p>
          {Object.values(STATE_LABEL).map(({ symbol, text }) => <div key={text}>{symbol} {text}</div>)}
        </details>
      </Panel>
      <FocusOn focus={focus} />
    </ReactFlow>
  )
}

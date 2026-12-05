import { useRef, useState } from 'react'
import { Badge } from '@/components/ui'
import NodeInspectorDrawer from '@/components/NodeInspectorDrawer'
import { flattenBom } from '@/components/BomBreakdown'
import type { BomNode } from '@/mock/data/everydayProducts'
import type { BomChange } from '@/utils/changeReview'
import { nodeFields } from '@/utils/changeReview'
import { updatePart } from '@/utils/productInteraction'

function layout(root: BomNode) {
  const nodes: { node: BomNode; x: number; y: number; parent?: { x: number; y: number } }[] = []
  function place(node: BomNode, depth: number, parent?: { x: number; y: number }) {
    const item = { node, x: 16 + depth * 244, y: 16 + nodes.length * 74, parent }
    nodes.push(item)
    node.children.forEach((child) => place(child, depth + 1, item))
  }
  place(root, 0)
  return nodes
}

export default function IndustrialFlowCanvas({ root, baseline, changes, onUpdate, onRun, submitting, running }: {
  root: BomNode
  baseline: BomNode
  changes: BomChange[]
  onUpdate: (action: (root: BomNode) => BomNode) => void
  onRun: () => void
  submitting: boolean
  running: boolean
}) {
  const [selectedId, setSelectedId] = useState<string>()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const nodes = layout(root)
  const selected = open ? nodes.find(({ node }) => node.part_id === selectedId)?.node : undefined
  const approved = flattenBom(baseline).find((node) => node.part_id === selectedId)
  const changed = new Set(changes.map(({ partId }) => partId))

  return (
    <>
      <div role="region" aria-label="BOM engineering canvas" tabIndex={0}
        className="max-h-[480px] max-w-full overflow-auto rounded-xl border border-line bg-[#F8FBFA] bg-[radial-gradient(#D6E2DF_1px,transparent_1px)] bg-[length:20px_20px] focus-visible:outline-2 focus-visible:outline-accent">
        <div className="relative" style={{ width: Math.max(...nodes.map(({ x }) => x)) + 224, height: nodes.length * 74 + 16 }}>
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" fill="none" stroke="#91A9A2" strokeWidth="1.5">
            {nodes.map(({ node, x, y, parent }) => parent && (
              <path key={node.part_id} className={running ? 'pipeline-edge-running' : undefined}
                d={`M${parent.x + 208} ${parent.y + 30} H${x - 18} V${y + 30} H${x}`} />
            ))}
          </svg>
          {nodes.map(({ node, x, y }) => (
            <button key={node.part_id} type="button" aria-haspopup="dialog" aria-label={`Inspect ${node.part_name}`}
              aria-pressed={selectedId === node.part_id}
              onClick={(event) => { trigger.current = event.currentTarget; setSelectedId(node.part_id); setOpen(true) }}
              style={{ left: x, top: y }}
              className="absolute h-[60px] w-52 rounded-lg border border-line bg-white px-3 text-left text-xs shadow-sm focus-visible:outline-2 focus-visible:outline-accent aria-pressed:border-accent">
              <span className="block truncate font-semibold">{node.part_name}</span>
              <span className="mt-0.5 flex items-center gap-1">
                <Badge>{node.type}</Badge>
                {selectedId === node.part_id && <span className="text-accent">Selected</span>}
                {changed.has(node.part_id) && <span className="text-amber-800">Changed</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <NodeInspectorDrawer node={selected} approved={approved} submitting={submitting}
        onClose={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()) }}
        onChange={(patch) => { if (selected) onUpdate((current) => updatePart(current, selected.part_id, (node) => ({ ...node, ...patch }))) }}
        onReset={() => {
          if (!selected || !approved) return
          const patch = Object.fromEntries(Object.keys(nodeFields).map((key) => [key, approved[key as keyof typeof nodeFields]]))
          onUpdate((current) => updatePart(current, selected.part_id, (node) => ({ ...node, ...patch })))
        }}
        onRun={onRun} />
    </>
  )
}

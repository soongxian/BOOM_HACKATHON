import { useRef, useState } from 'react'
import { Boxes, Package, Workflow, Play, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'
import { costDetails } from '@/mock/costing/engine'
import NodeInspectorDrawer from '@/components/NodeInspectorDrawer'
import { flattenBom } from '@/components/BomBreakdown'
import type { BomNode } from '@/mock/data/everydayProducts'
import type { BomChange } from '@/utils/changeReview'
import { nodeFields } from '@/utils/changeReview'
import { updatePart } from '@/utils/productInteraction'
import './IndustrialFlowCanvas.css'

const money = (value: number | undefined) => value === undefined ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)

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
  const [zoom, setZoom] = useState(0.8)
  const [onlyChanged, setOnlyChanged] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const all = flattenBom(root)
  const selected = open ? all.find((node) => node.part_id === selectedId) : undefined
  const approved = flattenBom(baseline).find((node) => node.part_id === selectedId)
  const changed = new Set(changes.map(({ partId }) => partId))
  const details = costDetails(root)
  const original = costDetails(baseline)
  const ranks = new Map<string, number>()
  function rank(node: BomNode): number {
    const column = node.children.length ? Math.max(...node.children.map(rank)) + 1 : node.type === 'BUY' ? 0 : 1
    ranks.set(node.part_id, column)
    return column
  }
  const last = rank(root)
  const visible = new Set<string>()
  function include(node: BomNode): boolean {
    const children = node.children.map(include).some(Boolean)
    const show = !onlyChanged || changed.has(node.part_id) || children
    if (show) visible.add(node.part_id)
    return show
  }
  include(root)
  const rows = new Map<number, number>()
  const nodes = all.filter((node) => visible.has(node.part_id)).map((node) => {
    const column = ranks.get(node.part_id) ?? 0
    const row = rows.get(column) ?? 0
    rows.set(column, row + 1)
    return { node, x: 32 + column * 296, y: 84 + row * 128 }
  })
  const width = (last + 2) * 296 + 64
  const height = Math.max(500, ...Array.from(rows.values(), (count) => count * 128 + 100))
  const outputX = 32 + (last + 1) * 296
  const rootCard = nodes.find(({ node }) => node.part_id === root.part_id)
  const delta = details && original ? details.total - original.total : undefined
  const colors = ['#5876e8', '#927aca', '#8ba0b8', '#d9a756', '#56a89a']

  return <>
    <section className="eco-flow" aria-label="Engineering cost flow">
      <header className="eco-flow-header"><div className="eco-flow-heading"><span className="eco-flow-logo"><Workflow size={20} /></span><div><h2>Engineering workflow</h2><p>{root.part_name} · Rev {baseline.revision} → {root.revision}</p></div></div><div className="eco-flow-actions"><span className="eco-flow-status"><i />{running ? 'Pipeline running' : 'Draft workspace'}</span><button className="eco-flow-run" disabled={running || submitting} onClick={onRun}><Play size={13} />{running ? 'Running…' : submitting ? 'Submitting…' : 'Run pipeline'}</button></div></header>
      <div className="eco-flow-tools"><div className="eco-flow-tabs" role="group" aria-label="Visible nodes"><button aria-pressed={!onlyChanged} onClick={() => setOnlyChanged(false)}>All nodes <span>{all.length}</span></button><button aria-pressed={onlyChanged} onClick={() => setOnlyChanged(true)}>Modified <span>{changed.size}</span></button></div><button className="eco-flow-reset" disabled={running || submitting || !changes.length} onClick={() => onUpdate((current) => ({ ...structuredClone(baseline), revision: current.revision }))}><RotateCcw size={13} />Reset changes</button></div>
      <div className="eco-flow-viewport" ref={viewport} role="region" aria-label="BOM engineering canvas" tabIndex={0}><div style={{ width: width * zoom, height: height * zoom }}><div className="eco-flow-stage" style={{ width, height, transform: `scale(${zoom})` }}>
        {Array.from({ length: last + 2 }, (_, column) => <div className="eco-flow-lane" key={column} style={{ left: 32 + column * 296 }}><span>{String(column + 1).padStart(2, '0')}</span>{column === 0 ? 'MATERIAL INPUTS' : column === last + 1 ? 'COST OUTPUT' : column === last ? 'FINAL ASSEMBLY' : 'SUB-ASSEMBLIES'}</div>)}
        <svg className="eco-flow-edges" width={width} height={height} aria-hidden="true">{nodes.flatMap((parent) => parent.node.children.map((child) => {
          const from = nodes.find(({ node }) => node.part_id === child.part_id)
          return from && <path key={child.part_id + parent.node.part_id} className={running ? 'pipeline-edge-running' : undefined} d={`M${from.x + 240} ${from.y + 52} C${from.x + 268} ${from.y + 52} ${parent.x - 28} ${parent.y + 52} ${parent.x} ${parent.y + 52}`} />
        }))}{rootCard && <path className={running ? 'pipeline-edge-running' : undefined} d={`M${rootCard.x + 240} ${rootCard.y + 52} H${outputX}`} />}</svg>
        {nodes.map(({ node, x, y }) => {
          const line = details?.lines.find((line) => line.node.part_id === node.part_id)
          const cost = line && Object.values(line.costs).reduce((sum, value) => sum + value, 0)
          const Icon = node.type === 'BUY' ? Package : Boxes
          return <button key={node.part_id} className={`eco-flow-node ${changed.has(node.part_id) ? 'is-modified' : ''}`} style={{ left: x, top: y }} aria-label={`Inspect ${node.part_name}`} aria-haspopup="dialog" aria-pressed={open && selectedId === node.part_id} onClick={(event) => { trigger.current = event.currentTarget; setSelectedId(node.part_id); setOpen(true) }}>
            {node.children.length > 0 && <i className="eco-flow-port port-in" />}<i className="eco-flow-port port-out" />
            <span className="eco-flow-node-top"><span className={`eco-flow-node-icon ${node.type === 'MAKE' ? 'is-make' : ''}`}><Icon size={17} /></span><span className="eco-flow-node-meta">{node.type === 'BUY' ? 'PURCHASED PART' : 'MANUFACTURING'}<small>{node.part_id}</small></span></span><strong className="eco-flow-node-name">{node.part_name}</strong><span className="eco-flow-node-bottom"><span>{changed.has(node.part_id) ? <em>Modified</em> : `Rev ${node.revision} · ${node.qty_per} ${node.uom}`}</span><b>{money(cost)}<small> /u</small></b></span>
          </button>
        })}
        {onlyChanged && !nodes.length && <p className="eco-flow-empty">No changes yet. Select All nodes to explore the workflow.</p>}
        <div className="eco-flow-output" style={{ left: outputX, top: 84 }} role="status"><i className="eco-flow-port port-in" /><span className="eco-flow-output-label">UNIT LANDED COST</span><strong>{money(details?.total)}</strong><p>Approved baseline <b>{money(original?.total)}</b></p>{delta !== undefined && <div className={`eco-flow-delta ${delta > 0 ? 'is-increase' : ''}`}>{delta > 0 ? '+' : ''}{money(delta)}<span>per unit variance</span></div>}<div className="eco-flow-cost-bar">{details && Object.values(details.totals).map((cost, index) => <span key={index} style={{ background: colors[index], width: `${details.total ? cost / details.total * 100 : 0}%` }} />)}</div>{details && Object.entries(details.totals).map(([pillar, cost], index) => <div className="eco-flow-cost-line" key={pillar}><span><i style={{ background: colors[index] }} />{pillar}</span><b>{money(cost)}</b></div>)}<footer>{running ? 'Processing cost review…' : 'Ready for cost review'}</footer></div>
      </div></div></div>
      <footer className="eco-flow-footer"><span><i />Live cost preview <span className="eco-flow-hint">· Click any part to edit</span></span><div><button aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom((value) => Math.max(0.5, value - 0.1))}><ZoomOut size={15} /></button><button aria-label="Reset zoom" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button><button aria-label="Zoom in" disabled={zoom >= 1.5} onClick={() => setZoom((value) => Math.min(1.5, value + 0.1))}><ZoomIn size={15} /></button><button onClick={() => { setZoom(Math.max(0.5, Math.min(1, (viewport.current?.clientWidth ?? width) / width))); viewport.current?.scrollTo(0, 0) }}>Fit</button></div></footer>
    </section>
    <NodeInspectorDrawer node={selected} approved={approved} submitting={submitting || running}
      onClose={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()) }}
      onChange={(patch) => { if (selected) onUpdate((current) => updatePart(current, selected.part_id, (node) => ({ ...node, ...patch }))) }}
      onReset={() => { if (!selected || !approved) return; const patch = Object.fromEntries(Object.keys(nodeFields).map((key) => [key, approved[key as keyof typeof nodeFields]])); onUpdate((current) => updatePart(current, selected.part_id, (node) => ({ ...node, ...patch }))) }}
      onRun={onRun} />
  </>
}

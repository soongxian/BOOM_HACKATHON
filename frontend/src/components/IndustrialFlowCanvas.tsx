import '@/legacyBoom/canvas.css'
import { useMemo, type ComponentType } from 'react'
import { IndustrialFlowCanvas as OriginalCanvas } from '@/legacyBoom/src/components/IndustrialFlowCanvas.jsx'
import { toOriginalBom, fromOriginalBom } from '@/legacyBoom/adapter.js'
import type { BomNode } from '@/mock/data/everydayProducts'
import type { BomChange } from '@/utils/changeReview'

type Props = {
  root: BomNode
  baseline: BomNode
  changes: BomChange[]
  onUpdate: (action: (root: BomNode) => BomNode) => void
  onRun: () => void
  submitting: boolean
  running: boolean
  onImport?: (baseline: BomNode, proposed: BomNode) => void
}
// The original JavaScript canvas keeps its own data shape and UI unchanged.
const Canvas = OriginalCanvas as ComponentType<{
  baseline: ReturnType<typeof toOriginalBom>
  proposed: ReturnType<typeof toOriginalBom>
  onChangeProposed: (node: ReturnType<typeof toOriginalBom>) => void
  onResetProposed: () => void
  onRunPipeline: () => void
  onImportPayload: (payload: { baseline: ReturnType<typeof toOriginalBom>; proposed: ReturnType<typeof toOriginalBom> }) => void
  isRunning: boolean
  submitting: boolean
}>

export default function IndustrialFlowCanvas({ root, baseline, onUpdate, onRun, submitting, running, onImport }: Props) {
  const originalBaseline = useMemo(() => toOriginalBom(baseline), [baseline])
  const originalProposed = useMemo(() => toOriginalBom(root), [root])
  return <Canvas baseline={originalBaseline} proposed={originalProposed}
    onChangeProposed={(node) => onUpdate(() => fromOriginalBom(node) as BomNode)}
    onResetProposed={() => onUpdate(() => structuredClone(baseline))}
    onRunPipeline={onRun} isRunning={running} submitting={submitting}
    onImportPayload={(payload) => {
      const approved = fromOriginalBom(payload.baseline) as BomNode
      const proposed = fromOriginalBom(payload.proposed) as BomNode
      if (onImport) onImport(approved, proposed)
      else onUpdate(() => proposed)
    }} />
}

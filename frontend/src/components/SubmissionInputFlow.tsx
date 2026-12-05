import { useState } from 'react'
import { Check } from 'lucide-react'
import { Badge, Label } from '@/components/ui'
import { ChangeReview, SubmitBar } from '@/components/CostingReview'
import { DraftImports } from '@/components/DraftImports'
import IndustrialFlowCanvas from '@/components/IndustrialFlowCanvas'
import ErpImportModal from '@/components/ErpImportModal'
import Disclosure from '@/components/Disclosure'
import { reviewChanges } from '@/utils/changeReview'
import { estimateCost } from '@/mock/costing/engine'
import BomBreakdown, { flattenBom } from '@/components/BomBreakdown'
import ManufacturingSettings from '@/components/ManufacturingSettings'
import PartEditor from '@/components/PartEditor'
import ProductScene, { BicycleDrawing } from '@/components/ProductScene'
import { bicycle, type BomNode } from '@/mock/data/everydayProducts'
import { updatePart } from '@/utils/productInteraction'
import { type Scenario, type createScenarioDraft } from '@/mock/data/scenarios'

const outcomeColors = {
  red: 'border-red-100 bg-red-50 text-red-800',
  amber: 'border-amber-100 bg-amber-50 text-amber-800',
  green: 'border-green-100 bg-green-50 text-green-800',
  blue: 'border-blue-100 bg-blue-50 text-blue-800',
}

export type CostingRequest = {
  baseline: BomNode
  proposed: BomNode
  scenarioId: string
  aiInstructions: string
}

type Props = {
  draft: ReturnType<typeof createScenarioDraft> | null
  scenarios: Scenario[]
  loadingScenario: boolean
  onSelect: (scenario: Scenario) => void
  onUpdate: (update: (root: BomNode) => BomNode) => void
  onImport: (baseline: BomNode, proposed: BomNode) => void
  pipelineRunning: boolean
  onRun: (request: CostingRequest) => Promise<void>
}

export default function SubmissionInputFlow({ draft, scenarios, loadingScenario, onSelect, onUpdate, onImport, onRun, pipelineRunning }: Props) {
  const [selectedId, setSelectedId] = useState('BIKE-FRAME')
  const [aiInstructions, setAiInstructions] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const root = draft?.proposed ?? bicycle
  const baseline = draft?.baseline ?? bicycle
  const parts = flattenBom(root).filter((node) => node.type === 'BUY')
  const part = parts.find((node) => node.part_id === selectedId) ?? parts[0]
  const activeId = part?.part_id ?? ''
  const approved = flattenBom(baseline).find((node) => node.part_id === activeId)
  const scenario = scenarios.find(({ id }) => id === draft?.scenarioId)
  const scenarioMaterial = scenario && flattenBom(scenario.proposed).find((node) => node.part_id === activeId)?.material_spec
  const changes = reviewChanges(baseline, root)

  async function runCosting() {
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await onRun({
        baseline: structuredClone(baseline),
        proposed: structuredClone({ ...root, revision: draft ? root.revision : 'B' }),
        scenarioId: draft?.scenarioId ?? 'bicycle-custom',
        aiInstructions: aiInstructions.trim(),
      })
    } catch {
      setError('Costing could not be submitted. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section aria-labelledby="configure-heading" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-accent">CONFIGURE A CHANGE · SEE THE WHOLE IMPACT</p>
          <h1 id="configure-heading" className="mt-2 text-2xl font-bold sm:text-3xl">A small change. What happens next?</h1>
          <p className="mt-2 text-sm text-muted">{draft?.scenarioId === 'erp-import'
            ? 'Select a purchased part in the BOM to change its material or supplier price.'
            : 'Pick a bicycle scenario, click a part, and try a new material or supplier price.'}</p>
        </div>
        <Badge>Example products · illustrative costs in USD</Badge>
      </div>
      <div role="group" aria-label="Bicycle scenarios" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {scenarios.map((scenario) => {
          const selected = draft?.scenarioId === scenario.id
          return (
            <button
              key={scenario.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(scenario)}
              className={`flex min-w-0 flex-col items-start gap-2 rounded-[9px] border p-3 text-left font-product focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${selected
                ? 'border-[#7898E1] bg-[#F8FAFF] ring-2 ring-blue-100'
                : 'border-line bg-white hover:border-[#7898E1]'}`}
            >
              <span className="flex w-full items-start justify-between gap-1 text-accent">
                <BicycleDrawing root={scenario.proposed} compact />
                {selected && <Check size={16} aria-hidden="true" />}
              </span>
              <span className="text-xs text-product">{scenario.stage}</span>
              <span className="text-sm font-semibold">{scenario.title}</span>
              <span className="text-xs text-product">{scenario.purpose}</span>
              <Badge className={`mt-auto rounded-md ${outcomeColors[scenario.tone]}`}>{scenario.outcome}</Badge>
            </button>
          )
        })}
      </div>
      <p role="status" className="sr-only">
        {loadingScenario ? 'Loading scenario…' : draft && `${draft.proposed.part_name} · Rev ${draft.baseline.revision} → Rev ${draft.proposed.revision} draft loaded`}
      </p>
      <div className="grid items-start gap-[21px] lg:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          {root.part_id === 'BICYCLE' && <ProductScene root={root} selectedId={activeId} onSelect={setSelectedId} />}
          <BomBreakdown root={root} selectedId={activeId} onSelect={setSelectedId} />
        </div>
        {part && (
          <PartEditor key={activeId + ':' + (draft?.scenarioId ?? 'bicycle-custom')} part={part} approved={approved} scenarioMaterial={scenarioMaterial}
            onChange={(change) => onUpdate((current) =>
              updatePart(current, activeId, (node) => ({ ...node, ...change })))} />
        )}
      </div>
      <ManufacturingSettings root={root} baseline={baseline} onUpdate={onUpdate} />
      <ChangeReview changes={changes} onUpdate={onUpdate}
        onRestore={() => onUpdate((current) => ({ ...structuredClone(baseline), revision: current.revision }))} />
      <Disclosure label="Engineering editor & imports" className="min-w-0 rounded-xl border border-line bg-white p-4 sm:p-6">
        <p className="mt-1 mb-4 text-sm text-product">Full flow canvas, technical fields, JSON / CSV and AI instructions.</p>
        <div className="grid min-w-0 gap-4">
          <IndustrialFlowCanvas root={root} baseline={baseline} changes={changes}
            onUpdate={onUpdate} onRun={runCosting} submitting={submitting} running={pipelineRunning} />
          <div><ErpImportModal onImport={onImport} /></div>
          <DraftImports root={root} onUpdate={onUpdate} />
          <div className="grid gap-2">
            <Label htmlFor="costing-ai-instructions">AI instructions</Label>
            <textarea id="costing-ai-instructions" value={aiInstructions}
              onChange={(event) => setAiInstructions(event.target.value)}
              className="min-h-20 w-full rounded-lg border border-line p-3 text-sm" />
          </div>
        </div>
      </Disclosure>
      <SubmitBar approved={estimateCost(baseline)} proposed={estimateCost(root)} onRun={runCosting} submitting={submitting} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </section>
  )
}

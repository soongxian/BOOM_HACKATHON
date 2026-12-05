import { useState } from 'react'
import { Check } from 'lucide-react'
import { Badge } from '@/components/ui'
import BomBreakdown from '@/components/BomBreakdown'
import ProductScene, { BicycleDrawing } from '@/components/ProductScene'
import { bicycle } from '@/mock/data/everydayProducts'
import { scenarios, type Scenario, type createScenarioDraft } from '@/mock/data/scenarios'

const outcomeColors = {
  red: 'border-red-100 bg-red-50 text-red-800',
  amber: 'border-amber-100 bg-amber-50 text-amber-800',
  green: 'border-green-100 bg-green-50 text-green-800',
  blue: 'border-blue-100 bg-blue-50 text-blue-800',
}

type Props = {
  draft: ReturnType<typeof createScenarioDraft> | null
  onSelect: (scenario: Scenario) => void
}

export default function SubmissionInputFlow({ draft, onSelect }: Props) {
  const [selectedId, setSelectedId] = useState('BIKE-FRAME')
  const root = draft?.proposed ?? bicycle

  return (
    <section aria-labelledby="configure-heading" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-accent">CONFIGURE A CHANGE · SEE THE WHOLE IMPACT</p>
          <h1 id="configure-heading" className="mt-2 text-2xl font-bold sm:text-3xl">A small change. What happens next?</h1>
          <p className="mt-2 text-sm text-muted">Pick a bicycle scenario, click a part, and try a new material or supplier price.</p>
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
        {draft && `${draft.proposed.part_name} · Rev ${draft.baseline.revision} → Rev ${draft.proposed.revision} draft loaded`}
      </p>
      <div className="grid items-start gap-[21px] lg:grid-cols-2">
        <ProductScene root={root} selectedId={selectedId} onSelect={setSelectedId} />
        <BomBreakdown root={root} selectedId={selectedId} onSelect={setSelectedId} />
      </div>
    </section>
  )
}

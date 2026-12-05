import { ArrowRight, Sparkles } from 'lucide-react'
import { Button, Card } from '@/components/ui'
import { usd } from '@/components/NumberField'
import type { BomChange } from '@/utils/changeReview'
import type { BomNode } from '@/mock/data/everydayProducts'

function display(value: BomChange['approved'], field: BomChange['field']) {
  if (value === null || value === '') return 'Unspecified'
  if (typeof value === 'string') return value
  if (['scrap_rate', 'labour_overhead', 'duty_rate'].includes(field)) {
    return value.toLocaleString('en-US', { style: 'percent', maximumFractionDigits: 6 })
  }
  if (['unit_price', 'labour_rate', 'machine_rate', 'monthly_storage_per_unit', 'handling_per_unit',
    'packaging_per_unit', 'freight_per_shipment', 'insurance_per_unit'].includes(field)) return usd.format(value)
  return String(value)
}

export function ChangeReview({ changes, onUpdate, onRestore }: {
  changes: BomChange[]
  onUpdate: (update: (root: BomNode) => BomNode) => void
  onRestore: () => void
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Change review</h2>
        <Button disabled={!changes.length} onClick={onRestore}>Restore current product</Button>
      </div>
      {changes.length ? (
        <ul className="mt-3 divide-y divide-line">
          {changes.map((change) => (
            <li key={change.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div className="min-w-0 break-words">
                <p className="font-semibold">{change.entity} · {change.label}</p>
                <p className="text-product">{display(change.approved, change.field)} → {display(change.proposed, change.field)}</p>
              </div>
              <Button aria-label={`Undo ${change.label} for ${change.entity}`} onClick={() => onUpdate(change.undo)}>Undo</Button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-product">No changes yet. Select a part and try a material or price change.</p>}
    </Card>
  )
}

export function SubmitBar({ approved, proposed, onRun, submitting }: {
  approved: number | null
  proposed: number | null
  onRun: () => void
  submitting: boolean
}) {
  const delta = approved === null || proposed === null ? null : proposed - approved
  const signed = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' })
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-xs font-semibold text-product">Instant estimate · per product</p>
        <p aria-live="polite" className="mt-1 flex flex-wrap items-center gap-2">
          <span className="money">{approved === null ? 'Unavailable' : usd.format(approved)}</span>
          <span aria-label="to">→</span>
          <span className="money">{proposed === null ? 'Unavailable' : usd.format(proposed)}</span>
          {delta !== null && <span className={`money ${delta > 0 ? 'text-red-700' : delta < 0 ? 'text-green-700' : 'text-product'}`}>{signed.format(delta)}</span>}
        </p>
        {proposed === null && <p className="mt-1 text-xs text-red-700">The draft contains invalid costing inputs.</p>}
        <p className="mt-2 text-sm text-product">Includes the current manufacturing plan. Final validation and AI findings follow submission.</p>
      </div>
      <Button variant="primary" className="w-full sm:w-auto" onClick={onRun} disabled={submitting}>
        <Sparkles size={16} aria-hidden="true" />{submitting ? 'Submitting…' : 'Run Costing'}<ArrowRight size={16} aria-hidden="true" />
      </Button>
    </Card>
  )
}

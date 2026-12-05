import { useState } from 'react'
import { ArrowLeft, Settings2, Truck, Warehouse } from 'lucide-react'
import { Button, Card, Label } from '@/components/ui'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RangeControl from '@/components/RangeControl'
import { toOriginalBom, fromOriginalBom } from '@/legacyBoom/adapter.js'
import { patchProduct, productionSteps, type OriginalBom } from '@/legacyBoom/configureSupport'
import { bicycle, type BomNode } from '@/mock/data/everydayProducts'
import type { createScenarioDraft } from '@/mock/data/scenarios'
import '@/legacyBoom/src/product-input.css'

const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
type Draft = ReturnType<typeof createScenarioDraft> | null

export default function WorkflowSettings({ draft, onUpdate, threshold, onThresholdChange, disabled, onBack }: {
  draft: Draft
  onUpdate: (update: (root: BomNode) => BomNode) => void
  threshold: string
  onThresholdChange: (value: string) => void
  disabled: boolean
  onBack: () => void
}) {
  const [operationIndex, setOperationIndex] = useState(0)
  const proposed = toOriginalBom(draft?.proposed ?? bicycle) as OriginalBom
  const baseline = toOriginalBom(draft?.baseline ?? bicycle) as OriginalBom
  const operations = productionSteps(proposed)
  const oldOperations = productionSteps(baseline)
  const activeIndex = Math.min(operationIndex, Math.max(operations.length - 1, 0))
  const operation = operations[activeIndex]
  const oldOperation = operation && oldOperations.find((item) => item.path.join() === operation.path.join() && item.step.op_seq === operation.step.op_seq)

  function editOperation(field: string, value: number) {
    if (!operation) return
    onUpdate((root) => fromOriginalBom(patchProduct(toOriginalBom(root) as OriginalBom, operation.path, field, value, operation.index)) as BomNode)
  }
  function editSection(section: 'warehouse' | 'logistics', field: string, value: number) {
    onUpdate((root) => {
      const copy = structuredClone(toOriginalBom(root)) as OriginalBom
      if (section === 'warehouse') copy.warehouse = { storage_days: 0, ...copy.warehouse, [field]: value }
      else copy.logistics = { freight_cost_per_shipment: 0, shipment_lot_size: 100, ...copy.logistics, [field]: value }
      return fromOriginalBom(copy) as BomNode
    })
  }

  return <div className="touch-input space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold text-ink">Settings</h1><p className="mt-1 text-sm text-product">Production, storage, delivery and review threshold</p></div>
      <Button variant="outline" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Back to workbench</Button>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><Settings2 size={18} aria-hidden="true" /> Production &amp; labour</h2>
        {operation ? <>
          <div className="mt-4 grid gap-2"><Label htmlFor="settings-production-step">Production step</Label>
            <Select value={String(activeIndex)} disabled={disabled} onValueChange={(value) => setOperationIndex(Number(value))}>
              <SelectTrigger id="settings-production-step"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{operations.map((item, index) => <SelectItem key={`${item.path.join()}-${item.index}`} value={String(index)}>{item.step.op_name}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
          </div>
          <RangeControl label="Run time per product" value={operation.step.run_time_min ?? 0} current={oldOperation?.step.run_time_min}
            max={Math.max((oldOperation?.step.run_time_min ?? 10) * 2, 30)} step={0.1} format={(value) => `${value} min`} suffix="min"
            disabled={disabled} onChange={(value) => editOperation('run_time_min', value)} />
          <RangeControl label="Labour rate per hour" value={operation.step.labor_rate_per_hr ?? 0} current={oldOperation?.step.labor_rate_per_hr}
            max={100} step={0.5} format={money} prefix="$" fixedDecimals={2} disabled={disabled} onChange={(value) => editOperation('labor_rate_per_hr', value)} />
        </> : <p className="mt-4 text-sm text-product">No production operations are available for this product.</p>}
      </Card>
      <Card className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><Warehouse size={18} aria-hidden="true" /> Warehouse</h2>
        <RangeControl label="Days in storage" value={proposed.warehouse?.storage_days ?? 0} current={baseline.warehouse?.storage_days ?? 0}
          max={60} step={1} format={(value) => `${value} days`} suffix="days" disabled={disabled}
          onChange={(value) => editSection('warehouse', 'storage_days', value)} />
      </Card>
      <Card className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink"><Truck size={18} aria-hidden="true" /> Delivery</h2>
        <RangeControl label="Freight per shipment" value={proposed.logistics?.freight_cost_per_shipment ?? 0}
          current={baseline.logistics?.freight_cost_per_shipment ?? 0} max={1000} step={5} format={money} prefix="$" fixedDecimals={2}
          disabled={disabled} onChange={(value) => editSection('logistics', 'freight_cost_per_shipment', value)} />
        <RangeControl label="Units per shipment" value={proposed.logistics?.shipment_lot_size ?? 100}
          current={baseline.logistics?.shipment_lot_size} min={1} max={1000} step={1}
          disabled={disabled} onChange={(value) => editSection('logistics', 'shipment_lot_size', value)} />
      </Card>
      <Card className="min-w-0">
        <h2 className="text-lg font-semibold text-ink">Materiality threshold</h2>
        <RangeControl label="Threshold percentage" value={Number(threshold) || 0}
          min={0} max={100} step={1} inputStep="any" suffix="%" format={(value) => `${value}%`}
          disabled={disabled} onChange={(value) => onThresholdChange(String(value))} />
      </Card>
    </div>
  </div>
}

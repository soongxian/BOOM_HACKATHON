import { useId, useState } from 'react'
import { flattenBom } from '@/components/BomBreakdown'
import { Input, Label } from '@/components/ui'
import { NumberField } from '@/components/NumberField'
import type { BomNode } from '@/mock/data/everydayProducts'
import { updateOperation, updatePart } from '@/utils/productInteraction'

const productionFields = [
  ['setup_minutes', 'Setup minutes'],
  ['labour_minutes', 'Run minutes'],
  ['machine_minutes', 'Machine minutes'],
  ['labour_rate', 'Labour rate (USD/hour)'],
  ['machine_rate', 'Machine rate (USD/hour)'],
  ['headcount', 'Headcount'],
  ['labour_overhead', 'Labour overhead'],
] as const

const storageFields = [
  ['storage_days', 'Storage days'],
  ['monthly_storage_per_unit', 'Monthly storage (USD/unit)'],
  ['handling_per_unit', 'Handling (USD/unit)'],
  ['packaging_per_unit', 'Packaging (USD/unit)'],
] as const

const deliveryFields = [
  ['freight_per_shipment', 'Freight (USD/shipment)'],
  ['shipment_lot_size', 'Shipment lot size'],
  ['duty_rate', 'Customs duty'],
  ['insurance_per_unit', 'Insurance (USD/unit)'],
] as const

type RootUpdate = (update: (root: BomNode) => BomNode) => void

function TextSetting({ label, value, approved, options, onCommit }: {
  label: string
  value: string
  approved?: string
  options?: string[]
  onCommit: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="grid min-w-0 gap-1">
      <Label htmlFor={id}>{label}</Label>
      {options ? (
        <select id={id} value={value} aria-describedby={id + '-approved'}
          onChange={(event) => onCommit(event.target.value)}
          className="h-9 rounded-lg border border-line bg-white px-3 text-sm text-product focus-visible:outline-2 focus-visible:outline-accent">
          {[...new Set([...options, value])].map((option) => <option key={option}>{option}</option>)}
        </select>
      ) : (
        <Input key={value} id={id} defaultValue={value} aria-describedby={id + '-approved'}
          onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
          onBlur={(event) => {
            const next = event.currentTarget.value.trim() || value
            event.currentTarget.value = next
            if (next !== value) onCommit(next)
          }} />
      )}
      <p id={id + '-approved'} className="text-xs text-product">Approved: {approved ?? 'Unspecified'}</p>
    </div>
  )
}

export default function ManufacturingSettings({ root, baseline, onUpdate }: {
  root: BomNode
  baseline: BomNode
  onUpdate: RootUpdate
}) {
  const [operationKey, setOperationKey] = useState('')
  const id = useId()
  const approvedNodes = flattenBom(baseline)
  const operations = flattenBom(root).flatMap((node) => node.routing_steps.map((step) => ({
    key: node.part_id + ':' + step.operation, node, step,
  })))
  const active = operations.find(({ key }) => key === operationKey) ?? operations[0]
  const approvedNode = approvedNodes.find((node) => node.part_id === active?.node.part_id)
  const approvedStep = approvedNode?.routing_steps.find((step) => step.operation === active?.step.operation)
  const warehouse = root.warehouse
  const logistics = root.logistics

  function changeWarehouse(change: Partial<NonNullable<BomNode['warehouse']>>) {
    onUpdate((current) => current.warehouse
      ? { ...current, warehouse: { ...current.warehouse, ...change } }
      : current)
  }

  function changeDelivery(change: Partial<NonNullable<BomNode['logistics']>>) {
    onUpdate((current) => current.logistics
      ? { ...current, logistics: { ...current.logistics, ...change } }
      : current)
  }

  return (
    <section className="space-y-3 rounded-xl border border-line bg-white p-[23px] font-product" aria-labelledby={id + '-heading'}>
      <div>
        <p className="text-xs font-semibold tracking-wide text-[#315C53]">KEEP THE REAL WORKFLOW</p>
        <h2 id={id + '-heading'} className="mt-1 text-xl font-bold">Production, storage &amp; delivery</h2>
        <p className="mt-1 text-sm text-product">Existing settings are prefilled. Open only what you need to change.</p>
      </div>
      <details className="rounded-lg border border-line bg-[#F8FBFA] p-3">
        <summary className="cursor-pointer text-sm font-semibold">Production / labour</summary>
        {active && (
          <div className="mt-3 grid gap-3">
            <Label htmlFor={id + '-operation'}>Operation</Label>
            <select id={id + '-operation'} value={active.key} onChange={(event) => setOperationKey(event.target.value)}
              className="w-full rounded-lg border border-line bg-white p-2 text-sm text-product focus-visible:outline-2 focus-visible:outline-accent">
              {operations.map(({ key, node, step }) => <option key={key} value={key}>{node.part_name} · Op {step.operation} · {step.description}</option>)}
            </select>
            <div key={active.key} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {productionFields.map(([field, label]) => (
                <NumberField key={field} label={label} value={active.step[field]} approved={approvedStep?.[field]}
                  percent={field === 'labour_overhead'} integer={field === 'headcount'} min={field === 'headcount' ? 1 : 0}
                  onCommit={(value) => onUpdate((current) => updateOperation(current, active.node.part_id, active.step.operation, { [field]: value }))} />
              ))}
              <NumberField label="Standard lot size" value={active.node.standard_lot_size ?? 1}
                approved={approvedNode?.standard_lot_size ?? undefined} integer min={1}
                onCommit={(standard_lot_size) => onUpdate((current) => updatePart(current, active.node.part_id, (node) => ({ ...node, standard_lot_size })))} />
            </div>
          </div>
        )}
      </details>
      <details className="rounded-lg border border-line bg-[#F8FBFA] p-3">
        <summary className="cursor-pointer text-sm font-semibold">Warehouse</summary>
        {warehouse && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <TextSetting label="Storage type" value={warehouse.type} approved={baseline.warehouse?.type}
              options={['STANDARD', 'CLIMATE_CONTROLLED', 'OUTDOOR']} onCommit={(type) => changeWarehouse({ type })} />
            {storageFields.map(([field, label]) => (
              <NumberField key={field} label={label} value={warehouse[field]} approved={baseline.warehouse?.[field]}
                onCommit={(value) => changeWarehouse({ [field]: value })} />
            ))}
          </div>
        )}
      </details>
      <details className="rounded-lg border border-line bg-[#F8FBFA] p-3">
        <summary className="cursor-pointer text-sm font-semibold">Delivery</summary>
        {logistics && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <TextSetting label="Freight mode" value={logistics.mode} approved={baseline.logistics?.mode}
              options={['TRUCK', 'RAIL', 'SEA', 'AIR']} onCommit={(mode) => changeDelivery({ mode })} />
            <TextSetting label="Origin" value={logistics.supplier} approved={baseline.logistics?.supplier}
              onCommit={(supplier) => changeDelivery({ supplier })} />
            {deliveryFields.map(([field, label]) => (
              <NumberField key={field} label={label} value={logistics[field]} approved={baseline.logistics?.[field]}
                percent={field === 'duty_rate'} integer={field === 'shipment_lot_size'} min={field === 'shipment_lot_size' ? 1 : 0}
                onCommit={(value) => changeDelivery({ [field]: value })} />
            ))}
          </div>
        )}
      </details>
    </section>
  )
}

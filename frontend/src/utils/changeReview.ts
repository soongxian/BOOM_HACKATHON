import type { BomNode } from '@/mock/data/everydayProducts'
import { updatePart } from '@/utils/productInteraction'

export const nodeFields = {
  qty_per: 'Quantity per parent', scrap_rate: 'Scrap', unit_price: 'Unit price',
  standard_lot_size: 'Standard lot size', material_spec: 'Material specification',
} as const

const fields = {
  ...nodeFields,
  setup_minutes: 'Setup minutes', labour_minutes: 'Run minutes', machine_minutes: 'Machine minutes',
  labour_rate: 'Labour rate', machine_rate: 'Machine rate', headcount: 'Headcount',
  labour_overhead: 'Labour overhead', type: 'Storage type', storage_days: 'Storage days',
  monthly_storage_per_unit: 'Monthly storage', handling_per_unit: 'Handling',
  packaging_per_unit: 'Packaging', mode: 'Freight mode', supplier: 'Origin',
  freight_per_shipment: 'Freight per shipment', shipment_lot_size: 'Shipment lot size',
  duty_rate: 'Customs duty', insurance_per_unit: 'Insurance',
} as const

type Value = string | number | null
type Field = keyof typeof fields

export type BomChange = {
  id: string
  partId: string
  entity: string
  field: Field
  label: string
  approved: Value
  proposed: Value
  undo: (root: BomNode) => BomNode
}

export function reviewChanges(approved: BomNode, proposed: BomNode): BomChange[] {
  const byId = new Map<string, BomNode>()
  function index(node: BomNode) {
    byId.set(node.part_id, node)
    node.children.forEach(index)
  }
  index(approved)
  const changes: BomChange[] = []

  function visit(node: BomNode) {
    const baseline = byId.get(node.part_id)
    if (!baseline) return
    function compare<T extends object>(scope: string, before: T, after: T, keys: (keyof T & Field)[],
      replace: (current: BomNode, key: keyof T, value: T[keyof T]) => BomNode) {
      for (const key of keys) {
        if (before[key] === after[key]) continue
        changes.push({
          id: node.part_id + ':' + scope + ':' + key,
          partId: node.part_id,
          entity: [node.part_name, scope].filter(Boolean).join(' · '),
          field: key, label: fields[key], approved: before[key] as Value, proposed: after[key] as Value,
          undo: (root) => updatePart(root, node.part_id, (current) => replace(current, key, before[key])),
        })
      }
    }
    compare('', baseline, node, Object.keys(nodeFields) as (keyof typeof nodeFields)[],
      (current, key, value) => ({ ...current, [key]: value }))
    for (const step of node.routing_steps) {
      const original = baseline.routing_steps.find((item) => item.operation === step.operation)
      if (!original) continue
      compare('Op ' + step.operation, original, step,
        ['setup_minutes', 'labour_minutes', 'machine_minutes', 'labour_rate', 'machine_rate', 'headcount', 'labour_overhead'],
        (current, key, value) => ({
          ...current, routing_steps: current.routing_steps.map((item) =>
            item.operation === step.operation ? { ...item, [key]: value } : item),
        }))
    }
    if (node.warehouse && baseline.warehouse) {
      compare('Warehouse', baseline.warehouse, node.warehouse,
        ['type', 'storage_days', 'monthly_storage_per_unit', 'handling_per_unit', 'packaging_per_unit'],
        (current, key, value) => current.warehouse ? { ...current, warehouse: { ...current.warehouse, [key]: value } } : current)
    }
    if (node.logistics && baseline.logistics) {
      compare('Delivery', baseline.logistics, node.logistics,
        ['mode', 'supplier', 'freight_per_shipment', 'shipment_lot_size', 'duty_rate', 'insurance_per_unit'],
        (current, key, value) => current.logistics ? { ...current, logistics: { ...current.logistics, [key]: value } } : current)
    }
    node.children.forEach(visit)
  }
  visit(proposed)
  return changes
}

import type { BomNode, RoutingStep } from '@/mock/data/everydayProducts'
import { flattenBom, parseNonnegative, updateOperation, updatePart } from '@/utils/productInteraction'
import { record, type JsonValue } from '@/utils/json'
export { record, list } from '@/utils/json'

export const label = (value: JsonValue | undefined): string => {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  const item = record(value)
  return [item.title, item.message, item.summary, item.description, item.rationale, item.question, item.name].find((text): text is string => typeof text === 'string') ?? ''
}

const nodeFields = ['qty_per', 'scrap_rate', 'unit_price', 'standard_lot_size', 'material_spec'] as const
const routingFields = ['setup_minutes', 'labour_minutes', 'machine_minutes', 'labour_rate', 'machine_rate', 'headcount', 'labour_overhead'] as const
const warehouseFields = ['type', 'storage_days', 'monthly_storage_per_unit', 'handling_per_unit', 'packaging_per_unit'] as const
const deliveryFields = ['mode', 'supplier', 'freight_per_shipment', 'shipment_lot_size', 'duty_rate', 'insurance_per_unit'] as const

const aliases: Record<string, string> = {
  setup_time_min: 'setup_minutes', run_time_min: 'labour_minutes', machine_time_min: 'machine_minutes',
  labor_rate_per_hr: 'labour_rate', machine_rate_per_hr: 'machine_rate', labor_headcount: 'headcount',
  labor_overhead_pct: 'labour_overhead', duty_fraction: 'duty_rate', storage_type: 'type', origin: 'supplier',
  monthly_storage_rate: 'monthly_storage_per_unit', handling: 'handling_per_unit', packaging: 'packaging_per_unit',
  insurance: 'insurance_per_unit', storage_rate_per_unit_month: 'monthly_storage_per_unit',
  handling_cost_per_unit: 'handling_per_unit', packaging_cost_per_unit: 'packaging_per_unit',
  freight_mode: 'mode', origin_region: 'supplier', freight_cost_per_shipment: 'freight_per_shipment',
  customs_duty_pct: 'duty_rate', insurance_cost_per_unit: 'insurance_per_unit',
}

export type DraftPatch = { target: string; op?: number; field: string; apply: (root: BomNode) => BomNode }

export function resolvePatch(root: BomNode, source: JsonValue): DraftPatch | null {
  const item = record(source)
  const patch = record(item.patch ?? item.suggested_patch ?? item.fix_patch)
  const rawField = patch.field ?? item.field
  const target = patch.entity_id ?? patch.part_id ?? item.entity_id ?? item.part_id
  if (typeof rawField !== 'string' || typeof target !== 'string') return null
  const segments = rawField.split('.')
  const section = segments.length === 2 && ['warehouse', 'logistics'].includes(segments[0]) ? segments[0] : ''
  const name = section ? segments[1] : rawField
  const field = Object.hasOwn(aliases, name) ? aliases[name] : name
  const value = patch.value ?? patch.new_value ?? patch[rawField] ?? patch[name] ?? patch[field]
  const op = patch.op_seq ?? patch.operation ?? item.op_seq
  const scope = String(patch.target_type ?? item.target_type ?? section).toLowerCase()
  const node = flattenBom(root).find((part) => part.part_id === target)
  if (!node) return null

  const numeric = typeof value === 'number' || typeof value === 'string' ? parseNonnegative(String(value)) : undefined
  const integer = numeric !== undefined && Number.isInteger(numeric) && numeric > 0
  if (op !== undefined && op !== null || ['operation', 'routing', 'routing_step', 'routing_operation'].includes(scope)) {
    if (typeof op !== 'number' || !node.routing_steps.some((step) => step.operation === op) ||
      !(routingFields as readonly string[]).includes(field) || numeric === undefined || (field === 'headcount' && !integer)) return null
    return { target, op, field, apply: (current) => updateOperation(current, target, op, { [field]: numeric } as Partial<RoutingStep>) }
  }
  if (scope === 'warehouse' || (field !== 'type' && (warehouseFields as readonly string[]).includes(field))) {
    const next = field === 'type' ? typeof value === 'string' && value.trim() || undefined : numeric
    if (!node.warehouse || !(warehouseFields as readonly string[]).includes(field) || next === undefined) return null
    return { target, field, apply: (current) => updatePart(current, target, (part) =>
      part.warehouse ? { ...part, warehouse: { ...part.warehouse, [field]: next } } : part) }
  }
  if (['delivery', 'logistics'].includes(scope) || (deliveryFields as readonly string[]).includes(field)) {
    const next = ['mode', 'supplier'].includes(field) ? typeof value === 'string' && value.trim() || undefined : numeric
    if (!node.logistics || !(deliveryFields as readonly string[]).includes(field) || next === undefined ||
      (field === 'shipment_lot_size' && !integer)) return null
    return { target, field, apply: (current) => updatePart(current, target, (part) =>
      part.logistics ? { ...part, logistics: { ...part.logistics, [field]: next } } : part) }
  }
  if (scope && !['part', 'node', 'bom', 'bom_node', 'material', 'buy', 'make'].includes(scope)) return null
  if (!(nodeFields as readonly string[]).includes(field)) return null
  const next = field === 'material_spec' ? typeof value === 'string' ? value : undefined : numeric
  if (next === undefined || (field === 'unit_price' && node.type !== 'BUY') ||
    (field === 'standard_lot_size' && (node.type !== 'MAKE' || !integer))) return null
  return { target, field, apply: (current) => updatePart(current, target, (part) => ({ ...part, [field]: next })) }
}

export function applyPatches(root: BomNode, patches: DraftPatch[]) {
  return patches.reduce((current, patch) => patch.apply(current), root)
}

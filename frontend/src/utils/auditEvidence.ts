import type { AuditEntry, Submission } from '@/api/client'
import { stageStates } from '@/api/adapter'
import type { BomNode } from '@/mock/data/everydayProducts'
import { label, record } from '@/utils/analysisPatches'
import { varianceFields } from '@/mock/costing/bridge'
import { displaySubmissionTitle, formatRevision } from '@/utils/revision'

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const signedCurrency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' })
const percentage = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: 'exceptZero' })
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined
export const evidenceMoney = (value: number | undefined, signed = false) => value === undefined ? '—' : (signed ? signedCurrency : currency).format(value)
export const evidencePercent = (value: number | undefined) => value === undefined ? '—' : percentage.format(value) + '%'
export const evidenceDate = (value: unknown) => {
  const text = label(value)
  return text && Number.isFinite(Date.parse(text)) ? new Date(text).toLocaleString() : text || '—'
}

export function evidenceCosts(variance: unknown) {
  const wire = record(variance)
  const baseline = number(wire.old_standard_cost ?? wire.baseline_total)
  const proposed = number(wire.new_standard_cost ?? wire.proposed_total)
  const delta = number(wire.cost_delta ?? wire.total_cost_delta ?? wire.delta) ?? (baseline !== undefined && proposed !== undefined ? proposed - baseline : undefined)
  const pct = number(wire.cost_delta_pct ?? wire.total_cost_delta_pct ?? wire.delta_pct) ?? (baseline && delta !== undefined ? delta / baseline * 100 : undefined)
  return { baseline, proposed, delta, pct }
}

export function evidenceStages(submission: Submission) {
  const { pct } = evidenceCosts(submission.variance)
  const threshold = submission.request.materiality_threshold_pct
  const material = pct !== undefined && Number.isFinite(threshold) && Math.abs(pct) >= threshold
  const states = stageStates(submission.status, undefined, material)
  if ((submission.status === 'APPROVED' || submission.status === 'REJECTED') && !submission.ai_variance_report) states[3] = 'skipped'
  if (/WARN/i.test(label(record(submission.ai_semantic_result).status))) states[1] = 'warning'
  return { states, material }
}

export function evidenceVariance(variance: unknown) {
  const wire = record(variance)
  return Object.entries(varianceFields).map(([key, name]) => ({
    name, value: number(wire[key.replace(/_total$/, '')] ?? wire[key]),
  })).filter(({ value }) => value !== undefined)
}

export function auditSummary(entry: AuditEntry, submission?: Submission) {
  const embedded = record(submission ?? entry.evidence ?? entry.submission)
  const request = record(embedded.request)
  const decision = record(embedded.decision ?? entry.decision)
  const costs = evidenceCosts(embedded.variance)
  const rawStatus = label(entry.status ?? decision.action ?? decision.decision ?? entry.decision ?? entry.action ?? embedded.status)
  const status = /^approve/i.test(rawStatus) ? 'Approved' : /^reject/i.test(rawStatus) ? 'Rejected' : rawStatus || 'Unknown'
  const id = entry.submission_id ?? label(embedded.submission_id)
  return {
    id, status,
    title: displaySubmissionTitle(label(entry.title ?? entry.product ?? entry.product_name ?? request.title ?? record(request.proposed).part_name)) || 'Submission',
    reviewer: label(entry.reviewer_name ?? entry.reviewer ?? entry.actor ?? decision.actor) || '—',
    comment: label(entry.comment ?? decision.comment),
    date: evidenceDate(entry.decided_at ?? entry.timestamp ?? decision.decided_at ?? embedded.completed_at ?? entry.created_at),
    delta: number(entry.delta ?? entry.cost_delta ?? entry.total_cost_delta) ?? costs.delta,
    pct: number(entry.cost_delta_pct) ?? costs.pct,
    risk: label(entry.risk_level ?? record(embedded.ai_variance_report).risk_level),
    offline: id.startsWith('demo-'),
  }
}

export type EvidenceChange = { id: string; component: string; field: string; before: string; after: string; kind: 'Added' | 'Removed' | 'Changed' }
const fieldLabels: Record<string, string> = {
  part_name: 'Part name', revision: 'Revision', type: 'Type', uom: 'Unit of measure', qty_per: 'Quantity per parent',
  scrap_rate: 'Scrap rate', unit_price: 'Unit price', standard_lot_size: 'Standard lot size', material_spec: 'Material specification',
  notes: 'Notes', description: 'Description', setup_minutes: 'Setup time (min)', labour_minutes: 'Labour time (min)',
  machine_minutes: 'Machine time (min)', labour_rate: 'Labour rate / hour', machine_rate: 'Machine rate / hour',
  headcount: 'Headcount', labour_overhead: 'Labour overhead', storage_days: 'Storage days', monthly_storage_per_unit: 'Monthly storage / unit',
  handling_per_unit: 'Handling / unit', packaging_per_unit: 'Packaging / unit', mode: 'Freight mode', supplier: 'Supplier / origin',
  freight_per_shipment: 'Freight / shipment', shipment_lot_size: 'Shipment lot size', duty_rate: 'Customs duty', insurance_per_unit: 'Insurance / unit',
}
const moneyFields = new Set(['unit_price', 'labour_rate', 'machine_rate', 'monthly_storage_per_unit', 'handling_per_unit', 'packaging_per_unit', 'freight_per_shipment', 'insurance_per_unit'])
const fractionFields = new Set(['scrap_rate', 'labour_overhead', 'duty_rate'])
function fieldValue(value: unknown, key: string) {
  if (typeof value === 'number') {
    if (moneyFields.has(key)) return currency.format(value)
    if (fractionFields.has(key)) return new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 4 }).format(value)
  }
  return label(value) || '—'
}

export function evidenceChanges(baseline: BomNode, proposed: BomNode): EvidenceChange[] {
  function index(root: BomNode) {
    const nodes = new Map<string, { node: BomNode; parent: string }>()
    function visit(node: BomNode, parent: string) {
      nodes.set(node.part_id, { node, parent })
      node.children.forEach((child) => visit(child, node.part_id))
    }
    visit(root, 'Root assembly')
    return nodes
  }
  const old = index(baseline), next = index(proposed)
  const changes: EvidenceChange[] = []
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const before = old.get(id), after = next.get(id)
    const component = (after?.node.part_name ?? before?.node.part_name ?? id) + ' · ' + id
    function add(scope: string, field: string, a: string, b: string, kind: EvidenceChange['kind'] = 'Changed') {
      changes.push({ id: `${id}:${scope}:${field}`, component, field: [scope, field].filter(Boolean).join(' · '), before: a, after: b, kind })
    }
    if (!before || !after) {
      const item = after ?? before!
      const detail = `${formatRevision(item.node.revision) || '—'} · ${item.node.type} · Qty ${item.node.qty_per} · Parent: ${item.parent}`
      add('', 'Component', before ? detail : '—', after ? detail : '—', after ? 'Added' : 'Removed')
      continue
    }
    if (before.parent !== after.parent) add('', 'Parent assembly', before.parent, after.parent)
    function compare(scope: string, a: unknown, b: unknown, keys: string[]) {
      const first = record(a), second = record(b)
      for (const key of keys) {
        if ((first[key] ?? null) === (second[key] ?? null)) continue
        add(scope, fieldLabels[key] ?? key, fieldValue(first[key], key), fieldValue(second[key], key), !a ? 'Added' : !b ? 'Removed' : 'Changed')
      }
    }
    compare('', before.node, after.node, ['part_name', 'revision', 'type', 'uom', 'qty_per', 'scrap_rate', 'unit_price', 'standard_lot_size', 'material_spec', 'notes'])
    const oldSteps = new Map(before.node.routing_steps.map((step) => [step.operation, step]))
    const newSteps = new Map(after.node.routing_steps.map((step) => [step.operation, step]))
    for (const op of new Set([...oldSteps.keys(), ...newSteps.keys()])) {
      compare(`Operation ${op}`, oldSteps.get(op), newSteps.get(op), ['description', 'setup_minutes', 'labour_minutes', 'machine_minutes', 'labour_rate', 'machine_rate', 'headcount', 'labour_overhead'])
    }
    compare('Warehouse', before.node.warehouse, after.node.warehouse, ['type', 'storage_days', 'monthly_storage_per_unit', 'handling_per_unit', 'packaging_per_unit'])
    compare('Logistics', before.node.logistics, after.node.logistics, ['mode', 'supplier', 'freight_per_shipment', 'shipment_lot_size', 'duty_rate', 'insurance_per_unit'])
  }
  return changes
}

import axios from 'axios'
import type { BomNode, RoutingStep } from '@/mock/data/everydayProducts'
import { record, type JsonObject, type JsonValue } from '@/utils/json'

const baseURL = import.meta.env?.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') || ''
const http = axios.create({ baseURL, timeout: 10000, headers: { Accept: 'application/json' } })

export type SubmissionRequest = {
  title: string
  submitted_by: string
  department: string
  change_notes: string
  materiality_threshold_pct: number
  use_cached_ai: boolean
  baseline: BomNode
  proposed: BomNode
}

export type Status = 'QUEUED' | 'HARD_PASSED' | 'AI_PASSED' | 'COSTED' |
  'INVESTIGATED' | 'AWAITING_FINANCE' | 'APPROVED' | 'REJECTED' |
  'BLOCKED_HARD_RULE' | 'BLOCKED_AI_SEMANTIC' | 'FAILED'

export type Submission = {
  submission_id: string
  created_at: string
  status: Status
  request: SubmissionRequest
  hard_rule_violations?: Finding[] | { violations?: Finding[] } | null
  ai_semantic_result?: SemanticReport | Finding[] | null
  variance?: CostVariance | null
  ai_variance_report?: InvestigationReport | null
  decision?: FinanceDecision | null
  error?: string | null
}

export type Finding = {
  rule_id?: string; severity?: string; field?: string; message?: string
  entity_id?: string | null; part_id?: string; current_value?: JsonValue
  suggested_value?: JsonValue; suggested_fix?: string | null; patch?: JsonObject | null
}
export type SemanticReport = {
  status?: 'PASS' | 'WARN' | 'BLOCK'; findings?: Finding[]; passed?: boolean
  cached?: boolean; used_fallback_mock?: boolean; message?: string
}
export type CostVariance = Partial<Record<
  'old_standard_cost' | 'new_standard_cost' | 'cost_delta' | 'cost_delta_pct' |
  'price_variance' | 'usage_scrap_variance' | 'labor_variance' | 'machine_variance' |
  'routing_rate_time_variance_total' | 'warehouse_variance' | 'logistics_variance' |
  'structural_variance' | 'reconciliation_residual' | 'baseline_total' | 'proposed_total' |
  'delta' | 'delta_pct' | 'total_cost_delta' | 'total_cost_delta_pct' | 'price_variance_total' |
  'usage_scrap_variance_total' | 'labor_variance_total' | 'machine_variance_total' |
  'warehouse_variance_total' | 'logistics_variance_total' | 'structural_variance_total', number | null>> & {
  material?: boolean
  material_diffs?: JsonObject[]; routing_diffs?: JsonObject[]
  warehouse_diffs?: JsonObject[]; logistics_diffs?: JsonObject[]
}
export type InvestigationReport = {
  risk_level?: string; executive_summary?: string; recommended_action?: string
  root_causes?: { entity_id: string; description: string; impact: number; impact_pct: number }[]
  follow_up_questions?: string[]
  value_suggestions?: {
    entity_id: string; field: string; current_value?: JsonValue; suggested_value?: JsonValue
    estimated_delta_per_unit: number; patch: JsonObject
  }[]
  cached?: boolean; used_fallback_mock?: boolean; mode?: string; model_used?: string
}

export type Decision = 'APPROVED' | 'REJECTED'
export type FinanceAction = { action: 'APPROVE' | 'REJECT'; actor: string; comment?: string }
export type FinanceDecision = Omit<FinanceAction, 'comment'> & { comment?: string | null; decided_at?: string }
export type AuditEntry = JsonObject & {
  submission_id?: string
  created_at?: string
  decided_at?: string
  reviewer_name?: string
  delta?: number
  decision?: FinanceDecision | string | null
  status?: string
  evidence?: Submission
  submission?: Submission
}
export type CatalogScenario = { id?: string; scenario_id?: string; title?: string; name?: string; baseline?: BomNode; proposed?: BomNode }
export type ScenarioPair = { baseline: BomNode; proposed: BomNode; mutations: JsonValue[] }
type ScenarioCatalogResponse = CatalogScenario[] | { scenarios?: CatalogScenario[] }
type WireRoutingStep = Partial<RoutingStep> & {
  op_seq?: number; op_name?: string; setup_time_min?: number; run_time_min?: number
  machine_time_min?: number; labor_rate_per_hr?: number; machine_rate_per_hr?: number
  labor_headcount?: number; labor_overhead_pct?: number
}
type WireWarehouse = Partial<NonNullable<BomNode['warehouse']>> & {
  storage_type?: string; storage_rate_per_unit_month?: number
  handling_cost_per_unit?: number; packaging_cost_per_unit?: number
}
type WireLogistics = Partial<NonNullable<BomNode['logistics']>> & {
  freight_mode?: string; origin_region?: string; freight_cost_per_shipment?: number
  customs_duty_pct?: number; insurance_cost_per_unit?: number
}
type WireBomNode = Omit<Partial<BomNode>, 'children' | 'routing_steps' | 'warehouse' | 'logistics'> & {
  children?: WireBomNode[]
  routing_steps?: WireRoutingStep[]
  warehouse?: WireWarehouse | null
  logistics?: WireLogistics | null
}

export function normalizeBom(node: BomNode | WireBomNode): BomNode {
  if (!node || typeof node !== 'object' || Array.isArray(node)) throw new Error('The API returned an invalid BOM node.')
  const value = node as WireBomNode
  return {
    ...value,
    children: Array.isArray(value.children) ? value.children.map(normalizeBom) : [],
    routing_steps: Array.isArray(value.routing_steps) ? value.routing_steps.map((step) => ({
      operation: step.operation ?? step.op_seq ?? 0,
      description: step.description ?? step.op_name ?? '',
      setup_minutes: step.setup_minutes ?? step.setup_time_min ?? 0,
      machine_minutes: step.machine_minutes ?? step.machine_time_min ?? 0,
      machine_rate: step.machine_rate ?? step.machine_rate_per_hr ?? 0,
      labour_minutes: step.labour_minutes ?? step.run_time_min ?? 0,
      labour_rate: step.labour_rate ?? step.labor_rate_per_hr ?? 0,
      headcount: step.headcount ?? step.labor_headcount ?? 1,
      labour_overhead: step.labour_overhead ?? step.labor_overhead_pct ?? 0,
    })) : [],
    warehouse: value.warehouse ? {
      type: value.warehouse.type ?? value.warehouse.storage_type ?? 'STANDARD',
      storage_days: value.warehouse.storage_days ?? 0,
      monthly_storage_per_unit: value.warehouse.monthly_storage_per_unit ?? value.warehouse.storage_rate_per_unit_month ?? 0,
      handling_per_unit: value.warehouse.handling_per_unit ?? value.warehouse.handling_cost_per_unit ?? 0,
      packaging_per_unit: value.warehouse.packaging_per_unit ?? value.warehouse.packaging_cost_per_unit ?? 0,
    } : null,
    logistics: value.logistics ? {
      mode: value.logistics.mode ?? value.logistics.freight_mode ?? '',
      supplier: value.logistics.supplier ?? value.logistics.origin_region ?? '',
      freight_per_shipment: value.logistics.freight_per_shipment ?? value.logistics.freight_cost_per_shipment ?? 0,
      shipment_lot_size: value.logistics.shipment_lot_size ?? 1,
      duty_rate: value.logistics.duty_rate ?? value.logistics.customs_duty_pct ?? 0,
      insurance_per_unit: value.logistics.insurance_per_unit ?? value.logistics.insurance_cost_per_unit ?? 0,
    } : null,
  } as BomNode
}

function toWireBom(node: BomNode): WireBomNode {
  return {
    part_id: node.part_id, part_name: node.part_name, revision: node.revision, type: node.type,
    uom: node.uom, qty_per: node.qty_per, scrap_rate: node.scrap_rate, unit_price: node.unit_price,
    standard_lot_size: node.standard_lot_size, material_spec: node.material_spec,
    children: (node.children ?? []).map(toWireBom),
    routing_steps: (node.routing_steps ?? []).map((step) => ({
      op_seq: step.operation, op_name: step.description, setup_time_min: step.setup_minutes,
      run_time_min: step.labour_minutes, machine_time_min: step.machine_minutes,
      labor_rate_per_hr: step.labour_rate, machine_rate_per_hr: step.machine_rate,
      labor_headcount: step.headcount, labor_overhead_pct: step.labour_overhead,
    })),
    warehouse: node.warehouse ? {
      storage_type: node.warehouse.type, storage_days: node.warehouse.storage_days,
      storage_rate_per_unit_month: node.warehouse.monthly_storage_per_unit,
      handling_cost_per_unit: node.warehouse.handling_per_unit,
      packaging_cost_per_unit: node.warehouse.packaging_per_unit,
    } : null,
    logistics: node.logistics ? {
      freight_mode: node.logistics.mode, origin_region: node.logistics.supplier,
      freight_cost_per_shipment: node.logistics.freight_per_shipment,
      shipment_lot_size: node.logistics.shipment_lot_size,
      customs_duty_pct: node.logistics.duty_rate,
      insurance_cost_per_unit: node.logistics.insurance_per_unit,
    } : null,
  }
}

export function normalizeSubmission(value: Submission): Submission {
  const request = value.request as SubmissionRequest & { baseline: WireBomNode; proposed: WireBomNode }
  return {
    ...value,
    variance: value.variance ? normalizeVariance(value.variance) : value.variance,
    request: { ...request, baseline: normalizeBom(request.baseline), proposed: normalizeBom(request.proposed) },
  }
}

const costAliases = {
  total_cost_delta: 'cost_delta', total_cost_delta_pct: 'cost_delta_pct',
  price_variance_total: 'price_variance', usage_scrap_variance_total: 'usage_scrap_variance',
  labor_variance_total: 'labor_variance', machine_variance_total: 'machine_variance',
  warehouse_variance_total: 'warehouse_variance', logistics_variance_total: 'logistics_variance',
  structural_variance_total: 'structural_variance',
} as const

export function normalizeVariance(value: CostVariance): CostVariance {
  const result = { ...value }
  for (const key of Object.keys(costAliases) as (keyof typeof costAliases)[]) {
    result[key] ??= value[costAliases[key]]
  }
  return result
}

function normalizeCatalog(value: ScenarioCatalogResponse): CatalogScenario[] | undefined {
  const items = Array.isArray(value) ? value : value.scenarios
  return Array.isArray(items) ? items.map((item) => ({
    ...item,
    baseline: item.baseline ? normalizeBom(item.baseline) : undefined,
    proposed: item.proposed ? normalizeBom(item.proposed) : undefined,
  })) : undefined
}

function normalizeScenarioPair(pair: ScenarioPair): ScenarioPair {
  return { ...pair, baseline: normalizeBom(pair.baseline), proposed: normalizeBom(pair.proposed) }
}

const submissionPath = (id: string) => '/api/submissions/' + encodeURIComponent(id)

export const api = {
  health: (signal?: AbortSignal) => http.get('/api/health', { signal }),
  scenarios: async (signal?: AbortSignal) => {
    const { data } = await http.get<ScenarioCatalogResponse>('/api/scenarios', { signal })
    return normalizeCatalog(data)
  },
  mutate: async (scenarioId: string, signal?: AbortSignal) =>
    normalizeScenarioPair((await http.post<ScenarioPair>('/api/scenarios/mutate', { scenario_id: scenarioId, mutations: [] }, { signal })).data),
  inject: async (scenarioId: string, pair: Pick<ScenarioPair, 'baseline' | 'proposed'>, signal?: AbortSignal) =>
    normalizeScenarioPair((await http.post<ScenarioPair>('/api/scenarios/mutate', {
      scenario_id: scenarioId, baseline: toWireBom(pair.baseline), proposed: toWireBom(pair.proposed), randomize: true,
    }, { signal })).data),
  submit: async (request: SubmissionRequest, signal?: AbortSignal) =>
    (await http.post<{ submission_id: string; ws_url?: string }>('/api/submissions', {
      ...request, baseline: toWireBom(request.baseline), proposed: toWireBom(request.proposed),
    }, { signal })).data,
  submissionEvidence: async (id: string, signal?: AbortSignal) =>
    (await http.get<unknown>(submissionPath(id), { signal })).data,
  submission: async (id: string, signal?: AbortSignal) =>
    normalizeSubmission((await http.get<Submission>(submissionPath(id), { signal })).data),
  decide: async (id: string, decision: FinanceAction, signal?: AbortSignal) =>
    normalizeSubmission((await http.post<Submission>(submissionPath(id) + '/decision', decision, { signal })).data),
  audit: async (signal?: AbortSignal) => (await http.get<AuditEntry[]>('/api/audit-logs', { signal })).data,
  parts: async (signal?: AbortSignal) => (await http.get('/Parts', { signal })).data,
}

export function socketUrl(id: string, supplied?: string) {
  const path = '/ws/pipeline/' + encodeURIComponent(id)
  const origin = new URL(baseURL || window.location.origin, window.location.origin)
  const url = new URL(supplied || path, origin)
  if (!baseURL) {
    url.host = origin.host
    url.protocol = origin.protocol
  }
  url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:'
  return url.toString()
}

export function unreachable<T>(error: T) {
  return axios.isAxiosError(error) && (
    error.response?.headers['x-boom-api-unreachable'] === '1' ||
    (!error.response && error.code === 'ERR_NETWORK')
  )
}

export const isConflict = <T,>(error: T) => axios.isAxiosError(error) && error.response?.status === 409

export function errorMessage<T>(error: T) {
  if (axios.isAxiosError<JsonValue>(error)) {
    const body = record(error.response?.data)
    if (typeof body?.detail === 'string') return body.detail
    if (typeof body?.message === 'string') return body.message
    if (typeof body.error === 'string') return body.error
    if (error.response) return 'The API returned HTTP ' + error.response.status + '.'
  }
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

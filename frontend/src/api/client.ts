import axios from 'axios'
import type { BomNode } from '@/mock/data/everydayProducts'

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
  hard_rule_violations?: unknown
  ai_semantic_result?: unknown
  variance?: unknown
  ai_variance_report?: unknown
  decision?: unknown
  error?: unknown
}

export type Decision = 'APPROVED' | 'REJECTED'
export type FinanceAction = { action: 'APPROVE' | 'REJECT'; actor: string; comment?: string }
export type AuditEntry = Record<string, unknown> & { submission_id?: string; created_at?: string; decision?: unknown; status?: string }
export type CatalogScenario = { id?: string; scenario_id?: string; title?: string; name?: string; baseline?: BomNode; proposed?: BomNode }
export type ScenarioPair = { baseline: BomNode; proposed: BomNode; mutations: unknown[] }

const submissionPath = (id: string) => '/api/submissions/' + encodeURIComponent(id)

export const api = {
  health: (signal?: AbortSignal) => http.get('/api/health', { signal }),
  scenarios: async (signal?: AbortSignal) => (await http.get<{ scenarios: CatalogScenario[] }>('/api/scenarios', { signal })).data.scenarios,
  mutate: async (scenarioId: string, signal?: AbortSignal) =>
    (await http.post<ScenarioPair>('/api/scenarios/mutate', { scenario_id: scenarioId, mutations: [] }, { signal })).data,
  inject: async (scenarioId: string, pair: Pick<ScenarioPair, 'baseline' | 'proposed'>, signal?: AbortSignal) =>
    (await http.post<ScenarioPair>('/api/scenarios/mutate', { scenario_id: scenarioId, ...pair, randomize: true }, { signal })).data,
  submit: async (request: SubmissionRequest, signal?: AbortSignal) =>
    (await http.post<{ submission_id: string; ws_url?: string }>('/api/submissions', request, { signal })).data,
  submission: async (id: string, signal?: AbortSignal) =>
    (await http.get<{ submission: Submission }>(submissionPath(id), { signal })).data.submission,
  decide: async (id: string, decision: FinanceAction, signal?: AbortSignal) =>
    (await http.post<{ submission: Submission }>(submissionPath(id) + '/decision', decision, { signal })).data.submission,
  audit: async (signal?: AbortSignal) => (await http.get<{ entries: AuditEntry[] }>('/api/audit-logs', { signal })).data.entries,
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

export function unreachable(error: unknown) {
  return axios.isAxiosError(error) && (
    error.response?.headers['x-boom-api-unreachable'] === '1' ||
    (!error.response && error.code === 'ERR_NETWORK')
  )
}

export const isConflict = (error: unknown) => axios.isAxiosError(error) && error.response?.status === 409

export function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data
    if (typeof body?.detail === 'string') return body.detail
    if (typeof body?.message === 'string') return body.message
    if (error.response) return 'The API returned HTTP ' + error.response.status + '.'
  }
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

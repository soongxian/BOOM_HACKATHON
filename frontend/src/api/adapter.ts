import type { CostingRequest } from '@/components/SubmissionInputFlow'
import { normalizeSubmission, type Status, type Submission, type SubmissionRequest } from './client'

export function submissionRequest(input: CostingRequest, threshold: string, cached: boolean): SubmissionRequest {
  const value = Number(threshold)
  if (!threshold.trim() || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error('Enter a materiality threshold between 0% and 100%.')
  }
  return {
    title: input.proposed.part_name + ' ECO · Rev ' + input.proposed.revision,
    submitted_by: 'Workbench user',
    department: 'Engineering',
    change_notes: input.aiInstructions,
    materiality_threshold_pct: value,
    use_cached_ai: cached,
    baseline: input.baseline,
    proposed: input.proposed,
  }
}

const progress: Record<Status, number> = {
  QUEUED: 0, HARD_PASSED: 1, AI_PASSED: 2, COSTED: 3, INVESTIGATED: 4,
  AWAITING_FINANCE: 5, APPROVED: 6, REJECTED: 6,
  BLOCKED_HARD_RULE: 6, BLOCKED_AI_SEMANTIC: 6, FAILED: 6,
}

export function isTerminal(status: Status) {
  return progress[status] === 6
}

export function isProcessingComplete(status: Status) {
  return status === 'AWAITING_FINANCE' || isTerminal(status)
}

export function snapshot(value: unknown, id: string): Submission | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Submission & {
    baseline?: SubmissionRequest['baseline']
    proposed?: SubmissionRequest['proposed']
    submitted_by?: string
    title?: string
    department?: string
    change_notes?: string
    materiality_threshold_pct?: number
    use_cached_ai?: boolean
    semantic_report?: unknown
    cost?: unknown
    investigation_report?: unknown
  }
  const state = normalizeSubmission({
    ...raw,
    request: raw.request ?? {
      baseline: raw.baseline,
      proposed: raw.proposed,
      submitted_by: raw.submitted_by ?? '',
      title: raw.title ?? '',
      department: raw.department ?? '',
      change_notes: raw.change_notes ?? '',
      materiality_threshold_pct: raw.materiality_threshold_pct ?? 5,
      use_cached_ai: raw.use_cached_ai ?? false,
    },
    ai_semantic_result: raw.ai_semantic_result ?? raw.semantic_report,
    variance: raw.variance ?? raw.cost,
    ai_variance_report: raw.ai_variance_report ?? raw.investigation_report,
  } as Submission)
  return state.submission_id === id && Object.hasOwn(progress, state.status) ? state : undefined
}

export function acceptSnapshot(current: Submission | null, incoming: Submission) {
  if (!current || current.submission_id !== incoming.submission_id) return incoming
  if (isTerminal(current.status) || progress[incoming.status] < progress[current.status]) return current
  return incoming
}

export function readFrame(text: string, id: string) {
  try {
    const frame = JSON.parse(text)
    return snapshot(frame?.submission ?? frame?.snapshot ?? frame?.data?.submission ?? frame?.data, id)
  } catch {
    return undefined
  }
}

export const stages = ['Data checks', 'AI engineering', 'Full cost', 'AI investigation', 'Finance sign-off'] as const
export type StageState = 'pending' | 'running' | 'passed' | 'warning' | 'blocked' | 'skipped' | 'error'

export function stageStates(current: Status | undefined, lastProgress: Status | undefined, material: boolean): StageState[] {
  if (!current) return stages.map(() => 'pending')
  if (current === 'APPROVED' || current === 'REJECTED') {
    return ['passed', 'passed', 'passed', material ? 'warning' : 'passed', current === 'APPROVED' ? 'passed' : 'blocked']
  }
  let stop = current === 'BLOCKED_HARD_RULE' ? 0 : current === 'BLOCKED_AI_SEMANTIC' ? 1 : -1
  if (current === 'FAILED') stop = Math.min(lastProgress ? progress[lastProgress] : 0, 4)
  if (stop >= 0) return stages.map((_, i) => i < stop ? 'passed' : i > stop ? 'skipped' : current === 'FAILED' ? 'error' : 'blocked')
  const done = Math.min(progress[current], 4)
  return stages.map((_, i) => i < done ? (i === 3 && material ? 'warning' : 'passed')
    : i === done ? (current === 'AWAITING_FINANCE' ? 'pending' : 'running') : 'pending')
}

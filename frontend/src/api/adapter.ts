import type { CostingRequest } from '@/components/SubmissionInputFlow'
import { normalizeSubmission, type Status, type Submission, type SubmissionRequest, type SemanticReport, type CostVariance, type InvestigationReport } from './client'
import { record, type JsonValue } from '@/utils/json'
import { formatRevision } from '@/utils/revision'

export function submissionRequest(input: CostingRequest, threshold: string, cached: boolean): SubmissionRequest {
  const value = Number(threshold)
  if (!threshold.trim() || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error('Enter a materiality threshold between 0% and 100%.')
  }
  return {
    title: [input.proposed.part_name, formatRevision(input.proposed.revision)].filter(Boolean).join(' · '),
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

type SnapshotPayload = Partial<Submission> & Partial<SubmissionRequest> & {
  semantic_report?: SemanticReport | null
  cost?: CostVariance | null
  investigation_report?: InvestigationReport | null
}

export function snapshot(value: JsonValue | undefined, id: string): Submission | undefined {
  const raw = record(value) as SnapshotPayload
  if (raw.submission_id !== id || !raw.status || !Object.hasOwn(progress, raw.status) ||
    typeof raw.created_at !== 'string') return undefined
  const input = raw.request ?? raw
  if (!input.baseline || !input.proposed) return undefined
  try {
    return normalizeSubmission({
      ...raw,
      submission_id: id,
      status: raw.status,
      created_at: raw.created_at,
      request: raw.request ?? {
        baseline: input.baseline,
        proposed: input.proposed,
        submitted_by: input.submitted_by ?? '',
        title: input.title ?? '',
        department: input.department ?? '',
        change_notes: input.change_notes ?? '',
        materiality_threshold_pct: input.materiality_threshold_pct ?? 5,
        use_cached_ai: input.use_cached_ai ?? false,
      },
      ai_semantic_result: raw.ai_semantic_result ?? raw.semantic_report,
      variance: raw.variance ?? raw.cost,
      ai_variance_report: raw.ai_variance_report ?? raw.investigation_report,
    })
  } catch {
    return undefined
  }
}

export function acceptSnapshot(current: Submission | null, incoming: Submission) {
  if (!current || current.submission_id !== incoming.submission_id) return incoming
  if (isTerminal(current.status) || progress[incoming.status] < progress[current.status]) return current
  return incoming
}

export function readFrame(text: string, id: string) {
  try {
    const frame = record(JSON.parse(text))
    return snapshot(frame.submission ?? frame.snapshot ?? record(frame.data).submission ?? frame.data, id)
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

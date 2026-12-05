import { AlertCircle, CheckCircle2, Circle, CircleMinus, LoaderCircle, ShieldAlert, TriangleAlert } from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui'
import { stages, stageStates, type StageState } from '@/api/adapter'
import type { Decision, Status, Submission } from '@/api/client'
import { usd } from '@/components/NumberField'

const stageStyle = {
  pending: [Circle, 'text-product'],
  running: [LoaderCircle, 'animate-spin text-accent'],
  passed: [CheckCircle2, 'text-green-700'],
  warning: [TriangleAlert, 'text-amber-700'],
  blocked: [ShieldAlert, 'text-red-700'],
  skipped: [CircleMinus, 'text-muted'],
  error: [AlertCircle, 'text-red-700'],
} as const

export function PipelineRail({ states }: { states: StageState[] }) {
  return (
    <ol aria-label="Pipeline stages" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
      {stages.map((name, index) => {
        const state = states[index]
        const [Icon, style] = stageStyle[state]
        return (
          <li key={name} aria-current={state === 'running' ? 'step' : undefined} className="flex items-start gap-2 rounded-lg border border-line p-3">
            <Icon size={17} aria-hidden="true" className={`mt-0.5 shrink-0 ${style}`} />
            <div><p className="text-xs font-semibold">{name}</p><p className="text-xs capitalize text-product">{state}</p></div>
          </li>
        )
      })}
    </ol>
  )
}

function messages(value: unknown): string[] {
  if (typeof value === 'string') return value ? [value] : []
  if (Array.isArray(value)) return value.flatMap(messages)
  if (!value || typeof value !== 'object') return []
  const item = value as Record<string, unknown>
  return messages(item.message ?? item.summary ?? item.reason ?? item.findings)
}

export default function PipelineAnalysis({ submission, connection, lastProgress, running, deciding, onDecision }: {
  submission: Submission | null
  connection: string
  lastProgress?: Status
  running: boolean
  deciding: boolean
  onDecision: (decision: Decision) => void
}) {
  const material = submission?.variance && typeof submission.variance === 'object' && 'material' in submission.variance
    ? Boolean(submission.variance.material) : false
  const offline = connection === 'Offline demo'
  const variance = submission?.variance as { baseline_total?: unknown; proposed_total?: unknown } | undefined
  const cached = (value: unknown) => offline || submission?.request?.use_cached_ai ||
    Boolean(value && typeof value === 'object' && 'cached' in value && value.cached)
  const findings = [
    { label: 'Data checks', value: submission?.hard_rule_violations },
    { label: 'Engineering review', value: submission?.ai_semantic_result, ai: true },
    { label: 'Variance investigation', value: submission?.ai_variance_report, ai: true },
  ]

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Review &amp; results</h1>
          {submission && <p className="mt-1 break-all font-mono text-xs text-product">Submission {submission.submission_id}</p>}
          {running && <p role="status" className="mt-1 text-sm text-product">Submitting…</p>}
        </div>
        <Badge className={offline ? 'border-amber-200 bg-amber-50 text-amber-800' : ''}>{connection}</Badge>
      </div>
      <div aria-live="polite">
        <PipelineRail states={stageStates(submission?.status, lastProgress, material)} />
      </div>
      {typeof variance?.baseline_total === 'number' && typeof variance.proposed_total === 'number' &&
        <p className="text-sm text-product">Cost per product: <span className="money">{usd.format(variance.baseline_total)} → {usd.format(variance.proposed_total)}</span></p>}
      {findings.map(({ label, value, ai }) => {
        const notes = messages(value)
        if (!notes.length) return null
        return (
          <div className="rounded-lg border border-line p-3" key={label}>
            <h2 className="text-sm font-semibold">{ai && cached(value) ? 'Cached ' + label.toLowerCase() : label}</h2>
            {notes.map((note, index) => <p className="mt-1 text-sm text-product" key={index}>{note}</p>)}
          </div>
        )
      })}
      {submission?.status === 'AWAITING_FINANCE' && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="mr-2 text-sm font-medium">Awaiting Finance sign-off</span>
          <Button disabled={deciding} variant="primary" onClick={() => onDecision('APPROVED')}>Approve</Button>
          <Button disabled={deciding} onClick={() => onDecision('REJECTED')}>Reject</Button>
        </div>
      )}
      {(submission?.status === 'APPROVED' || submission?.status === 'REJECTED') &&
        <p role="status" className="text-sm font-medium">Finance decision: {submission.status === 'APPROVED' ? 'Approved' : 'Rejected'}</p>}
    </Card>
  )
}

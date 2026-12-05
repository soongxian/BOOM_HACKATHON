import { AlertCircle, ArrowRight, CheckCircle2, Circle, CircleMinus, LoaderCircle, ShieldAlert, TriangleAlert } from 'lucide-react'
import { Card } from '@/components/ui'
import { stages, stageStates, type StageState } from '@/api/adapter'
import type { FinanceAction, Status, Submission } from '@/api/client'
import { record, type DraftPatch } from '@/utils/analysisPatches'
import GuardReportPanel from '@/components/GuardReportPanel'
import CostBridgeWorkbench from '@/components/CostBridgeWorkbench'
import AiVariancePanel from '@/components/AiVariancePanel'
import FinanceDecisionBar from '@/components/FinanceDecisionBar'

const stageStyle = {
  pending: [Circle, 'text-product'],
  running: [LoaderCircle, 'animate-spin text-accent'],
  passed: [CheckCircle2, 'text-green-700'],
  warning: [TriangleAlert, 'text-amber-700'],
  blocked: [ShieldAlert, 'text-red-700'],
  skipped: [CircleMinus, 'text-muted'],
  error: [AlertCircle, 'text-red-700'],
} as const

const stageSurface: Record<StageState, string> = {
  pending: 'border-line',
  running: 'pipeline-stage-running border-blue-300 bg-blue-50/60',
  passed: 'border-green-200 bg-green-50/40',
  warning: 'border-amber-400 bg-amber-50/70',
  blocked: 'border-red-300 bg-red-50/60',
  skipped: 'border-line bg-frame/40',
  error: 'border-red-300 bg-red-50/60',
}

export function PipelineRail({ states }: { states: StageState[] }) {
  return (
    <ol aria-label="Pipeline stages" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5 xl:gap-4">
      {stages.map((name, index) => {
        const state = states[index]
        const [Icon, style] = stageStyle[state]
        return (
          <li key={name} aria-current={state === 'running' ? 'step' : undefined} className={`relative flex items-start gap-2 rounded-lg border p-3 ${stageSurface[state]}`}>
            <Icon size={17} aria-hidden="true" className={`mt-0.5 shrink-0 ${style}`} />
            <div><p className="text-xs font-semibold">{name}</p><p className="text-xs capitalize text-product">{state}</p></div>
            {index < stages.length - 1 && <ArrowRight size={17} aria-hidden="true" className={`absolute -right-[17px] top-1/2 z-10 hidden -translate-y-1/2 bg-white xl:block ${state === 'running' ? 'animate-pulse text-accent' : state === 'passed' ? 'text-green-700' : 'text-muted'}`} />}
          </li>
        )
      })}
    </ol>
  )
}

export default function PipelineAnalysis({
  submission, connection, lastProgress, running, deciding, mutating, mutations, onDecision, onApply,
}: {
  submission: Submission | null
  connection: string
  lastProgress?: Status
  running: boolean
  deciding: boolean
  mutating: boolean
  mutations: string[]
  onDecision: (decision: FinanceAction) => void
  onApply: (patches: DraftPatch[]) => void
}) {
  const variance = record(submission?.variance)
  const deltaPct = variance.cost_delta_pct
  const material = variance.material === true || (submission !== null && typeof deltaPct === 'number' &&
    Math.abs(deltaPct) >= submission.request.materiality_threshold_pct)
  const offline = connection === 'Offline demo'
  const busy = running || deciding || mutating

  return (
    <div className="space-y-4">
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Review &amp; results</h1>
          {running && <p role="status" className="mt-1 text-sm text-product">Submitting…</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {submission && <FinanceDecisionBar submission={submission} busy={busy} onDecision={onDecision} />}
        </div>
      </div>
      <div aria-live="polite">
        <PipelineRail states={stageStates(submission?.status, lastProgress, material)} />
      </div>
      {mutations.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <div><p className="font-semibold">Injected changes</p>
            <ul className="text-product">{mutations.map((mutation, index) => <li key={index}>{mutation}</li>)}</ul></div>
        </div>
      )}
    </Card>
    {submission && (
      <div className="space-y-4" key={submission.submission_id}>
        <GuardReportPanel submission={submission} offline={offline} disabled={busy} onApply={onApply} />
        <CostBridgeWorkbench submission={submission} />
        <AiVariancePanel submission={submission} offline={offline} busy={busy} onApply={onApply} />
      </div>
    )}
    </div>
  )
}

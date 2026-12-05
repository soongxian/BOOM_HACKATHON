import { useEffect, useRef, useState } from 'react'
import { Badge, } from '@/components/ui'
import Disclosure from '@/components/Disclosure'
import { signedMoney } from '@/components/CostBridgeWorkbench'
import {  record } from '@/utils/analysisPatches'
import { api, errorMessage, type Submission } from '@/api/client'

function SubmissionEvidence({ id, embedded }: { id: string; embedded?: Submission }) {
  const [loaded, setLoaded] = useState<Submission>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const active = useRef<AbortController | null>(null)
  const evidence = embedded ?? loaded
  useEffect(() => () => active.current?.abort(), [])
  async function load() {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setLoading(true)
    setError('')
    try {
      const state = await api.submission(id, controller.signal)
      if (!controller.signal.aborted) {
        if (state?.submission_id !== id) throw new Error('The API did not return evidence for this submission.')
        setLoaded(state)
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }
  if (!evidence && (!id || id.startsWith('demo-'))) return '—'
  return (
    <Disclosure label="Submission evidence" onToggle={(event) => { if (event.currentTarget.open && !evidence && !loading && !error) void load() }}>
      {loading && <p role="status">Loading evidence…</p>}
      {error && <div className="space-y-1"><p role="alert" className="text-red-700">{error}</p>
        <Button onClick={() => void load()}>Retry</Button></div>}
      {Boolean(evidence) &&
        <pre className="mt-1 max-h-52 w-56 overflow-auto whitespace-pre-wrap break-all rounded bg-frame p-2">{JSON.stringify(evidence, null, 2)}</pre>}
    </Disclosure>
  )
}
import { Button, Card } from '@/components/ui'
import { deltaColor } from '@/components/CostBridgeWorkbench'
import { label } from '@/utils/analysisPatches'
import type { AuditEntry } from '@/api/client'
import { auditSummary, evidenceMoney, evidencePercent } from '@/utils/auditEvidence'
import SubmissionEvidenceDrawer, { DecisionBadge, RiskBadge } from '@/components/SubmissionEvidenceDrawer'

export default function FinanceAuditLog({ entries, loading, error, onRefresh }: {
  entries: AuditEntry[]; loading: boolean; error: string; onRefresh: () => void
}) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="text-2xl font-bold">Finance Audit Log</h1><p className="mt-1 text-sm text-product">Recorded decisions, cost impact and supporting submission evidence.</p></div>
        <Button disabled={loading} onClick={onRefresh}>Refresh</Button>
      </div>
      {loading && <p role="status" className="text-sm">Loading audit records…</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!entries.length && !loading && !error && <p className="text-sm text-product">No Finance decisions recorded.</p>}
      {entries.length > 0 && (
        <div className="overflow-auto">
          <table className="min-w-[920px] w-full text-left text-xs">
            <thead className="border-b border-line bg-frame"><tr>
              {['Timestamp', 'Product / submission', 'Reviewer', 'Decision', 'Cost variance', 'Risk', 'Comment', 'Evidence'].map((header) => <th key={header} className="p-3">{header}</th>)}
            </tr></thead>
            <tbody>{entries.map((entry, index) => {
              const decision = record(entry.decision)
              const evidence = record(entry.evidence ?? entry.submission)
              const variance = record(evidence.variance)
              const date = label(entry.timestamp ?? entry.decided_at ?? decision.decided_at ?? entry.created_at)
              const time = date && Number.isFinite(Date.parse(date)) ? new Date(date).toLocaleString() : date
              const status = label(entry.status ?? decision.action ?? decision.decision ?? entry.decision ?? entry.action)
              const title = label(entry.product ?? entry.product_name ?? entry.title ?? record(evidence.request).title)
              const reviewer = label(entry.reviewer ?? entry.reviewer_name ?? entry.actor ?? decision.actor)
              const comment = label(entry.comment ?? decision.comment)
              const cost = entry.cost_delta ?? entry.total_cost_delta ?? entry.delta ?? variance.total_cost_delta ?? variance.cost_delta ?? variance.delta
              const delta = typeof cost === 'number' && Number.isFinite(cost) ? cost : null
              const id = entry.submission_id ?? label(evidence.submission_id)
              const auditEvidence = entry.evidence ?? entry.submission
              const summary = auditSummary(entry)
              return (
                <tr className="align-top border-b border-line" key={label(entry.audit_id) || summary.id + ':' + index}>
                  <td className="p-3 whitespace-nowrap">{summary.date}</td>
                  <td className="p-3"><p className="font-semibold">{summary.title}</p><span className="block max-w-[220px] break-all font-mono text-xs text-muted">{summary.id || '—'}</span>{summary.offline && <p className="text-product">Offline demo</p>}</td>
                  <td className="p-3">{summary.reviewer}</td>
                  <td className="p-3"><DecisionBadge status={summary.status} /></td>
                  <td className={`money p-3 whitespace-nowrap ${deltaColor(summary.delta ?? 0)}`}><div className="font-semibold">{evidenceMoney(summary.delta, true)}</div><div>{evidencePercent(summary.pct)}</div></td>
                  <td className="p-3"><RiskBadge risk={summary.risk} /></td>
                  <td className="p-3 max-w-[230px] whitespace-pre-wrap break-words">{summary.comment || '—'}</td>
                  <td className="p-3"><SubmissionEvidenceDrawer entry={entry} /></td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Dialog, Tabs } from 'radix-ui'
import { ClipboardCheck, Download, FileText, X } from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui'
import { PipelineRail } from '@/components/PipelineAnalysis'
import GuardReportPanel from '@/components/GuardReportPanel'
import AiVariancePanel from '@/components/AiVariancePanel'
import CostBridgeWorkbench, { deltaColor } from '@/components/CostBridgeWorkbench'
import { api, errorMessage, type AuditEntry, type Submission } from '@/api/client'
import { snapshot } from '@/api/adapter'
import { label, record } from '@/utils/analysisPatches'
import { auditSummary, evidenceChanges, evidenceCosts, evidenceDate, evidenceMoney, evidencePercent, evidenceStages } from '@/utils/auditEvidence'

export function DecisionBadge({ status }: { status: string }) {
  return <Badge className={status === 'Approved' ? 'border-green-200 bg-green-50 text-green-800' : status === 'Rejected' ? 'border-red-200 bg-red-50 text-red-800' : ''}>{status}</Badge>
}

export function RiskBadge({ risk }: { risk: string }) {
  if (!risk) return <span className="text-xs text-muted">Not recorded</span>
  const color = /high|critical/i.test(risk) ? 'border-red-200 bg-red-50 text-red-800' : /medium|review|moderate|warn/i.test(risk) ? 'border-amber-200 bg-amber-50 text-amber-800' : /low/i.test(risk) ? 'border-green-200 bg-green-50 text-green-800' : ''
  return <Badge className={color}>{risk}</Badge>
}

function download(name: string, content: ArrayBuffer) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Allow the browser to begin the download before releasing the URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const tabs = [ ['overview', 'Overview'], ['bom', 'BOM changes'], ['cost', 'Cost analysis'], ['ai', 'AI review'] ] as const

function EvidenceReport({ entry, submission }: { entry: AuditEntry; submission: Submission }) {
  const summary = auditSummary(entry, submission)
  const costs = evidenceCosts(submission.variance)
  const report = record(submission.ai_variance_report)
  const threshold = submission.request.materiality_threshold_pct
  const { states, material } = evidenceStages(submission)
  const changes = evidenceChanges(submission.request.baseline, submission.request.proposed)
  const cells = [
    ['Baseline cost', evidenceMoney(costs.baseline)], ['Proposed cost', evidenceMoney(costs.proposed)],
    ['Cost variance', evidenceMoney(costs.delta, true)], ['Variance %', evidencePercent(costs.pct)],
  ]
  const details = [
    ['Submitted by', submission.request.submitted_by], ['Department', submission.request.department],
    ['Submitted at', evidenceDate(submission.created_at)], ['Materiality threshold', Number.isFinite(threshold) ? `${threshold}%` : '—'],
  ]
  return (
    <Tabs.Root defaultValue="overview" className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cells.map(([name, value], index) => <div key={name} className="min-w-0 rounded-lg border border-line bg-white p-3"><div className="text-xs text-product">{name}</div><div className={`money mt-1 break-words text-base font-semibold ${index >= 2 && costs.delta !== undefined ? deltaColor(costs.delta) : ''}`}>{value}</div></div>)}
      </div>
      <Tabs.List aria-label="Submission evidence sections" className="flex flex-wrap gap-1 rounded-lg border border-line bg-white p-1">
        {tabs.map(([value, text]) => <Tabs.Trigger key={value} value={value} className="flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium text-product hover:bg-frame data-[state=active]:bg-blue-50 data-[state=active]:text-accent">{text}{value === 'bom' ? ` (${changes.length})` : ''}</Tabs.Trigger>)}
      </Tabs.List>
      <Tabs.Content value="overview" className="space-y-4">
        <Card className="space-y-3"><h3 className="text-lg font-bold">Process validation</h3><PipelineRail states={states} />
          {material && <p className="text-sm font-medium text-amber-800">Cost variance meets or exceeds the {threshold}% materiality threshold.</p>}
        </Card>
        <Card className="space-y-3"><h3 className="text-lg font-bold">Submission details</h3>
          <dl className="grid gap-3 sm:grid-cols-2">{details.map(([name, value]) => <div key={name}><dt className="text-xs text-muted">{name}</dt><dd className="break-words text-sm font-medium">{value || '—'}</dd></div>)}</dl>
          {submission.request.change_notes && <div className="border-t border-line pt-3"><p className="text-xs font-semibold text-product">Change notes</p><p className="whitespace-pre-wrap break-words text-sm">{submission.request.change_notes}</p></div>}
        </Card>
        <Card className="space-y-2"><h3 className="text-lg font-bold">AI executive summary</h3>
          {submission.ai_variance_report ? <><p className="whitespace-pre-wrap break-words text-sm">{label(report.executive_summary) || 'No executive summary recorded.'}</p>{label(report.recommended_action) && <p className="text-sm"><strong>AI recommendation:</strong> {label(report.recommended_action)}</p>}</> : <p className="text-sm text-product">No variance investigation was recorded for this submission.</p>}
        </Card>
        <Card className="space-y-3"><h3 className="flex items-center gap-2 text-lg font-bold"><ClipboardCheck size={18} aria-hidden="true" />Finance decision</h3>
          <div className="flex flex-wrap items-center gap-2"><DecisionBadge status={summary.status} /><span className="text-sm font-semibold">{summary.reviewer}</span><span className="text-xs text-muted">{summary.date}</span></div>
          <div className="rounded-lg bg-frame p-3 text-sm"><div className="mb-1 text-xs font-semibold text-product">Reviewer comment</div><p className="whitespace-pre-wrap break-words">{summary.comment || 'No comment recorded.'}</p></div>
        </Card>
      </Tabs.Content>
      <Tabs.Content value="bom">
        <Card className="space-y-3"><h3 className="text-lg font-bold">Bill of materials changes</h3><p className="text-sm text-product">Comparison of the saved baseline and proposed BOM, including component, routing, storage and logistics changes.</p>
          {!changes.length ? <p className="text-sm text-product">No BOM changes recorded.</p> : <div className="overflow-x-auto"><table className="min-w-[620px] w-full text-left text-xs"><thead><tr className="border-b border-line bg-frame">{['Component', 'Changed field', 'Baseline', 'Proposed', 'Change'].map((name) => <th key={name} className="p-2">{name}</th>)}</tr></thead>
            <tbody>{changes.map((change) => <tr key={change.id} className="border-b border-line align-top"><td className="p-2 font-medium">{change.component}</td><td className="p-2">{change.field}</td><td className="p-2 break-words text-muted">{change.before}</td><td className="p-2 break-words font-medium">{change.after}</td><td className="p-2"><Badge className={change.kind === 'Added' ? 'bg-green-50 text-green-800' : change.kind === 'Removed' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'}>{change.kind}</Badge></td></tr>)}</tbody>
          </table></div>}
        </Card>
      </Tabs.Content>
      <Tabs.Content value="cost" className="space-y-4">
        {submission.variance ? <CostBridgeWorkbench submission={submission} audit /> : <Card><p className="text-sm text-product">No cost analysis was recorded.</p></Card>}
        <Card><h3 className="text-lg font-bold">Materiality assessment</h3><p className="mt-2 text-sm text-product">Threshold: {Number.isFinite(threshold) ? `${threshold}%` : 'Not recorded'} · Recorded variance: {evidencePercent(costs.pct)} · {costs.pct === undefined || !Number.isFinite(threshold) ? 'Not available' : material ? 'Threshold met or exceeded' : 'Below threshold'}</p></Card>
      </Tabs.Content>
      <Tabs.Content value="ai" className="space-y-4">
        <GuardReportPanel submission={submission} offline={summary.offline} disabled />
        <AiVariancePanel submission={submission} offline={summary.offline} busy={false} />
        {!submission.ai_variance_report && <Card><p className="text-sm text-product">No AI variance investigation was recorded.</p></Card>}
        {!submission.hard_rule_violations && !submission.ai_semantic_result && <Card><p className="text-sm text-product">No validation findings were recorded.</p></Card>}
      </Tabs.Content>
    </Tabs.Root>
  )
}

export default function SubmissionEvidenceDrawer({ entry }: { entry: AuditEntry }) {
  const baseSummary = auditSummary(entry)
  const embedded = entry.evidence ?? entry.submission
  const id = baseSummary.id
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState<Submission>()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])

  async function load() {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setLoading(true)
    setError('')
    try {
      const raw = embedded ?? await api.submissionEvidence(id, controller.signal)
      if (controller.signal.aborted) return
      const submission = snapshot(raw, id)
      if (!submission) throw new Error('The API did not return valid evidence for this submission.')
      setLoaded(submission)
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next) { setExportError(''); if (!loaded) void load() }
    else { active.current?.abort(); setLoading(false) }
  }

  if (!id || (!embedded && id.startsWith('demo-'))) return <span className="text-muted">—</span>
  const summary = auditSummary(entry, loaded)
  const filename = `submission-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`
  async function exportReport() {
    if (!loaded || exporting) return
    setExporting(true)
    setExportError('')
    try {
      const { buildEvidenceReportPdf } = await import('@/utils/auditEvidencePdf')
      download(filename + '.pdf', buildEvidenceReportPdf(entry, loaded))
    } catch (failure) {
      setExportError(errorMessage(failure))
    } finally {
      setExporting(false)
    }
  }
  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild><Button className="whitespace-nowrap" aria-label={`View evidence for ${summary.title}, submission ${id}`}><FileText size={15} aria-hidden="true" />View evidence</Button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/35" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-5xl flex-col border-l border-line bg-frame shadow-2xl">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-line bg-white p-4 sm:p-6">
            <div className="min-w-0 space-y-2"><Dialog.Title className="text-xl font-bold sm:text-2xl">Submission evidence</Dialog.Title><Dialog.Description className="text-sm font-semibold text-product">{summary.title} · Read-only audit report</Dialog.Description>
              <p className="break-all font-mono text-xs text-muted">{id}</p><div className="flex flex-wrap items-center gap-2"><DecisionBadge status={summary.status} /><span className="text-xs text-product">Risk:</span><RiskBadge risk={summary.risk} />{summary.offline && <Badge className="bg-amber-50 text-amber-800">Offline demo</Badge>}</div>
            </div>
            <Dialog.Close asChild><Button variant="ghost" aria-label="Close evidence"><X size={20} /></Button></Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6">
            {loading && <p role="status" className="rounded-lg border border-line bg-white p-4 text-sm">Loading submission evidence…</p>}
            {error && <Card className="space-y-3"><p role="alert" className="text-sm text-red-700">{error}</p><Button onClick={() => void load()}>Retry</Button></Card>}
            {loaded && <EvidenceReport entry={entry} submission={loaded} />}
          </div>
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-white p-3 sm:p-4">
            <span className="text-xs text-muted">Saved submission evidence · no changes can be made here</span>
            <div className="flex flex-wrap items-center gap-2">
              {exportError && <p role="alert" className="text-xs text-red-700">{exportError}</p>}
              <Button variant="primary" disabled={!loaded || exporting} title="Download PDF report" onClick={() => void exportReport()}>
                <Download size={15} aria-hidden="true" />{exporting ? 'Preparing PDF…' : 'Export report (PDF)'}
              </Button>
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

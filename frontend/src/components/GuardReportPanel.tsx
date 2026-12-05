import { Badge, Button, Card } from '@/components/ui'
import { label, list, record, resolvePatch, type DraftPatch } from '@/utils/analysisPatches'
import type { Submission } from '@/api/client'

export default function GuardReportPanel({ submission, offline, disabled, onApply }: {
  submission: Submission
  offline: boolean
  disabled: boolean
  onApply: (patches: DraftPatch[]) => void
}) {
  const semantic = submission.ai_semantic_result
  const report = record(semantic)
  const engineering = Array.isArray(semantic) ? semantic : list(report.findings ?? report.violations ?? report.issues)
  const hard = Array.isArray(submission.hard_rule_violations)
    ? submission.hard_rule_violations
    : list(record(submission.hard_rule_violations).violations)
  const groups = [
    { name: 'Hard data findings', rows: hard, summary: !hard.length && Array.isArray(submission.hard_rule_violations) ? 'No hard data violations reported.' : '' },
    { name: offline || report.cached === true || submission.request.use_cached_ai ? 'Cached engineering findings' : 'AI engineering findings',
      rows: engineering, summary: label(semantic) },
  ].filter(({ rows, summary }) => rows.length || summary)
  const patches = groups.flatMap(({ rows }) => rows.flatMap((item) => resolvePatch(submission.request.proposed, item) ?? []))
  if (!groups.length) return null

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Guard report</h2>
        {patches.length > 0 && <Button disabled={disabled} onClick={() => onApply(patches)}>Apply all fixes</Button>}
      </div>
      {groups.map(({ name, rows, summary }) => (
        <section key={name} className="space-y-2">
          <h3 className="text-sm font-semibold">{name}</h3>
          {summary && <p className="text-sm text-product">{summary}</p>}
          {rows.map((entry, index) => {
            const item = record(entry)
            const patch = resolvePatch(submission.request.proposed, entry)
            const current = label(item.current_value ?? item.actual_value)
            const suggested = label(item.suggested_value ?? record(item.patch).value)
            return (
              <article key={index} className="space-y-1 rounded-lg border border-line p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  {label(item.severity) && <Badge>{label(item.severity)}</Badge>}
                  <span className="font-mono text-xs">{[item.rule_id ?? item.rule_code, item.entity_id ?? item.part_id ?? item.entity, item.field].map(label).filter(Boolean).join(' · ')}</span>
                </div>
                <p>{label(entry)}</p>
                {(current || suggested) && <p className="text-product">Current: {current || '—'} · Suggested: {suggested || '—'}</p>}
                {label(item.suggested_fix ?? item.fix) && <p className="text-product">Suggested fix: {label(item.suggested_fix ?? item.fix)}</p>}
                {patch && <Button disabled={disabled} onClick={() => onApply([patch])}>Apply fix</Button>}
              </article>
            )
          })}
        </section>
      ))}
    </Card>
  )
}

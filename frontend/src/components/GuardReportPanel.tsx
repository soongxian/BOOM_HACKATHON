import { Badge, Button, Card } from '@/components/ui'
import { label, list, record, resolvePatch, type DraftPatch } from '@/utils/analysisPatches'
import { flattenBom } from '@/utils/productInteraction'
import type { Submission } from '@/api/client'
import type { JsonObject } from '@/utils/json'

const fieldNames: Record<string, string> = {
  qty_per: 'Quantity per parent', unit_price: 'Supplier price', material_spec: 'Material',
  scrap_rate: 'Scrap rate', standard_lot_size: 'Lot size',
}

function findingTitle(item: JsonObject, submission: Submission) {
  const id = label(item.entity_id ?? item.part_id ?? item.entity)
  const part = flattenBom(submission.request.proposed).find((node) => node.part_id === id)
  const rawField = label(item.field).split('.').at(-1) ?? ''
  const field = fieldNames[rawField] ?? rawField.replaceAll('_', ' ')
  return [part?.part_name ?? id, field].filter(Boolean).join(' · ')
}

export default function GuardReportPanel({ submission, offline, disabled, onApply }: {
  submission: Submission
  offline: boolean
  disabled: boolean
  onApply?: (patches: DraftPatch[]) => void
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
      rows: engineering, summary: label(semantic) || (label(report.status) ? `Engineering status: ${label(report.status)}` : '') },
  ].filter(({ rows, summary }) => rows.length || summary)
  const patches = groups.flatMap(({ rows }) => rows.flatMap((item) => resolvePatch(submission.request.proposed, item) ?? []))
  if (!groups.length) return null

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Guard report</h2>
        {onApply && patches.length > 0 && <Button disabled={disabled} onClick={() => onApply(patches)}>Apply all fixes</Button>}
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
                  {label(item.severity) && <Badge className={label(item.severity).toUpperCase() === 'BLOCK' ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-800'}>{label(item.severity)}</Badge>}
                  <span className="font-medium">{findingTitle(item, submission)}</span>
                </div>
                <p>{label(entry)}</p>
                {(current || suggested) && <p className="flex items-center gap-2 font-medium" aria-label={`Current ${current || 'not set'}, suggested ${suggested || 'not set'}`}>
                  <span className="rounded-md bg-red-50 px-2 py-0.5 text-red-700">{current || '—'}</span>
                  <span aria-hidden="true" className="text-muted">→</span>
                  <span className="rounded-md bg-green-50 px-2 py-0.5 text-green-700">{suggested || '—'}</span>
                </p>}
                {label(item.suggested_fix ?? item.fix) && <p className="text-product">Suggested fix: {label(item.suggested_fix ?? item.fix)}</p>}
                {onApply && patch && <Button disabled={disabled} onClick={() => onApply([patch])}>Apply fix</Button>}
              </article>
            )
          })}
        </section>
      ))}
    </Card>
  )
}

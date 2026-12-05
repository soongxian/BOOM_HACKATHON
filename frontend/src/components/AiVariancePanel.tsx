import { useState } from 'react'
import { Badge, Button, Card } from '@/components/ui'
import { usd } from '@/components/NumberField'
import { signedMoney } from '@/components/CostBridgeWorkbench'
import { applyPatches, label, list, record, resolvePatch, type DraftPatch } from '@/utils/analysisPatches'
import { estimateCost } from '@/mock/costing/engine'
import type { Submission } from '@/api/client'

function highlighted(text: string) {
  const decreasing = /decreas|lower|offset|sav|reduc/i.test(text) && !/increas|rises|adding/i.test(text)
  return text.split(/([+-]?\$?\d[\d,.]*%?)/g).map((part, index) =>
    /^[+-]?\$?\d/.test(part) ? <strong key={index} className={`rounded px-0.5 font-semibold ${decreasing ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>{part}</strong> : part,
  )
}

export default function AiVariancePanel({ submission, offline, busy, onApply }: {
  submission: Submission
  offline: boolean
  busy: boolean
  onApply?: (patches: DraftPatch[]) => void
}) {
  const [selected, setSelected] = useState<string[]>([])
  if (!submission.ai_variance_report) return null
  const report = record(submission.ai_variance_report)
  const cached = offline || submission.request.use_cached_ai || report.cached === true || /cache|offline/i.test(label(report.mode))
  const root = submission.request.proposed
  const suggestions = list(report.value_suggestions).map((value, index) => {
    const item = record(value)
    return { item, key: label(item.suggestion_id) + ':' + index, patch: resolvePatch(root, item) }
  })
  const patches = suggestions.flatMap(({ key, patch }) => patch && selected.includes(key) ? [patch] : [])
  const before = estimateCost(root)
  const after = patches.length ? estimateCost(applyPatches(root, patches)) : null
  const sections = [['Root causes', report.root_causes], ['Follow-up questions', report.follow_up_questions]] as const

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{cached ? 'Cached variance investigation' : 'AI variance investigation'}</h2>
        <div className="flex flex-wrap gap-2">
          {cached && <Badge>Cached</Badge>}
          {label(report.mode) && <Badge>{label(report.mode)}</Badge>}
          {label(report.risk_level) && <Badge className="border-amber-200 bg-amber-50 text-amber-900">Risk: {label(report.risk_level)}</Badge>}
        </div>
      </div>
      {label(report.model_used) && <p className="text-xs text-product">Model: {label(report.model_used)}</p>}
      <p className="text-sm">{highlighted(label(report.executive_summary ?? submission.ai_variance_report))}</p>
      {sections.map(([name, values]) => {
        const rows = list(values).map((value) => {
          const item = record(value)
          const text = label(value)
          const impact = typeof item.impact === 'number' && Number.isFinite(item.impact) ? signedMoney(item.impact) : ''
          return name === 'Root causes' ? [label(item.entity_id), text, impact && `Impact: ${impact}`].filter(Boolean).join(' · ') : text
        }).filter(Boolean)
        return rows.length ? <div key={name}><h3 className="text-sm font-semibold">{name}</h3>
          <ul className="ml-5 list-disc text-sm text-product">{rows.map((text, i) => <li key={i}>{highlighted(text)}</li>)}</ul>
        </div> : null
      })}
      {label(report.recommended_action) && <p className="text-sm text-product"><strong>Recommended action:</strong> <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-blue-800">{label(report.recommended_action).replaceAll('_', ' ')}</span></p>}
      {suggestions.length > 0 && (
        <section className="space-y-2 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">Value suggestions</h3>
          {suggestions.map(({ item, key, patch }) => {
            const title = [item.entity_id, item.target_type, item.op_seq === undefined ? undefined : 'Op ' + label(item.op_seq), item.field].map(label).filter(Boolean).join(' · ') || 'Suggestion'
            return <article className="rounded-lg border border-line p-3 text-sm" key={key}>
              {onApply ? <label className="flex items-start gap-2 font-medium">
                <input type="checkbox" checked={selected.includes(key)} disabled={!patch || busy}
                  onChange={(event) => setSelected((current) => event.target.checked ? [...current, key] : current.filter((id) => id !== key))} />
                {title}
              </label> : <p className="font-medium">{title}</p>}
              <p className="mt-1 break-words text-product">{label(item.current_value) || '—'} → {label(item.suggested_value) || '—'}</p>
              {label(item.rationale) && <p className="text-product">{label(item.rationale)}</p>}
              {typeof item.estimated_delta_per_unit === 'number' && Number.isFinite(item.estimated_delta_per_unit) &&
                <p className="text-product">Reported estimate per unit: <span className="money">{signedMoney(item.estimated_delta_per_unit)}</span></p>}
              {onApply && patch && <Button className="mt-2" disabled={busy} onClick={() => onApply([patch])}>Apply suggestion</Button>}
            </article>
          })}
          {onApply && <>
            <p className="text-xs text-product">The what-if uses the current manufacturing plan and selected patches. Confirm supplier quotes before acting.</p>
            {patches.length > 0 && <p role="status" className="text-sm">
            Local what-if: <span className="money">{before === null || after === null ? 'Unavailable' : usd.format(before) + ' → ' + usd.format(after) + ' (' + signedMoney(after - before) + ')'}</span>
          </p>}
            <Button variant="primary" disabled={busy || !patches.length} onClick={() => onApply(patches)}>Apply selected</Button>
          </>}
        </section>
      )}
    </Card>
  )
}

import { Card } from '@/components/ui'
import { usd } from '@/components/NumberField'
import { calculateBridge, varianceFields } from '@/mock/costing/bridge'
import { pillars } from '@/mock/costing/engine'
import { label, list, record } from '@/utils/analysisPatches'
import type { Submission } from '@/api/client'

const signed = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' })
const percent = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' })
const amount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined
export const deltaColor = (value: number) => value >= 0.005 ? 'text-red-700' : value <= -0.005 ? 'text-green-700' : 'text-product'
export const signedMoney = (value: number) => signed.format(Math.abs(value) < 0.005 ? 0 : value)

function Waterfall({ baseline, proposed, entries }: { baseline: number; proposed: number; entries: [string, number][] }) {
  let cursor = baseline
  const bars = [
    { label: 'Approved', from: 0, to: baseline, total: true },
    ...entries.map(([name, value]) => {
      const from = cursor
      cursor += value
      return { label: name, from, to: cursor, total: false }
    }),
    { label: 'Proposed', from: 0, to: proposed, total: true },
  ]
  const low = Math.min(0, ...bars.flatMap((bar) => [bar.from, bar.to]))
  const high = Math.max(1, ...bars.flatMap((bar) => [bar.from, bar.to]))
  const y = (value: number) => 92 - (value - low) / (high - low) * 76
  return (
    <svg viewBox="0 0 540 116" role="img" aria-label="Cost waterfall. Exact values follow in the variance table." className="w-full max-w-[700px]">
      {bars.map((bar, index) => {
        const x = 14 + index * 53
        const top = y(Math.max(bar.from, bar.to))
        const color = bar.total ? '#1D4ED8' : bar.to > bar.from ? '#B91C1C' : bar.to < bar.from ? '#15803D' : '#94A3B8'
        return <g key={bar.label}>
          <title>{bar.label}: {bar.total ? usd.format(bar.to) : signedMoney(bar.to - bar.from)}</title>
          <rect x={x} y={top} width="30" height={Math.max(1, Math.abs(y(bar.from) - y(bar.to)))} rx="2" fill={color} />
          {index < bars.length - 1 && <path d={`M${x + 30} ${y(bar.to)}h23`} stroke="#94A3B8" strokeDasharray="3 2" />}
          <text x={x + 15} y="108" textAnchor="middle" fontSize="9" fill="#26374C">{bar.total ? bar.label : index}</text>
        </g>
      })}
    </svg>
  )
}

function statusStyle(status: string) {
  if (/added/i.test(status)) return 'text-blue-700'
  if (/removed|deleted/i.test(status)) return 'text-muted line-through'
  return 'text-amber-800'
}

export default function CostBridgeWorkbench({ submission }: { submission: Submission }) {
  if (!submission.variance) return null
  const wire = record(submission.variance)
  const local = calculateBridge(submission.request.baseline, submission.request.proposed)
  const old = amount(wire.old_standard_cost ?? wire.baseline_total) ?? local?.old.total
  const next = amount(wire.new_standard_cost ?? wire.proposed_total) ?? local?.next.total
  if (old === undefined || next === undefined) return null
  const delta = amount(wire.total_cost_delta ?? wire.delta) ?? next - old
  const inputPct = wire.total_cost_delta_pct ?? wire.delta_pct
  const pct = old === 0 ? null : amount(inputPct) ?? delta / old * 100
  const entries = (Object.entries(varianceFields) as [keyof typeof varianceFields, string][])
    .map(([key, name]): [string, number] => [name, amount(wire[key]) ?? local?.breakdown[key] ?? 0])
  const categories = [
    ['Material', 'material_diffs', 'material'], ['Routing', 'routing_diffs', 'labour'],
    ['Warehouse', 'warehouse_diffs', 'warehouse'], ['Logistics', 'logistics_diffs', 'logistics'],
  ] as const

  return (
    <Card className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold">Cost bridge</h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([['Approved cost', usd.format(old)], ['Proposed cost', usd.format(next)], ['Delta', signedMoney(delta)],
          ['Delta %', pct === null ? '—' : percent.format(pct) + '%']] as const).map(([name, value], i) => (
          <div className="rounded-lg border border-line p-3" key={name}>
            <dt className="text-xs text-product">{name}</dt><dd className={`money mt-1 text-sm font-semibold ${i >= 2 ? deltaColor(delta) : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {local && (
        <div className="overflow-auto">
          <table className="w-full text-left text-xs">
            <caption className="pb-2 text-left font-semibold">Deterministic cost pillars</caption>
            <thead><tr className="border-b border-line"><th>Pillar</th><th className="text-right">Approved</th><th className="text-right">Proposed</th></tr></thead>
            <tbody>{pillars.map((pillar) => <tr key={pillar} className="border-b border-line">
              <th className="py-1 capitalize font-medium">{pillar}</th><td className="money text-right">{usd.format(local.old.totals[pillar])}</td><td className="money text-right">{usd.format(local.next.totals[pillar])}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      <Waterfall baseline={old} proposed={next} entries={entries} />
      <table className="w-full text-left text-xs">
        <caption className="pb-2 text-left font-semibold">Variance breakdown</caption>
        <tbody>{entries.map(([name, value], index) => <tr key={name} className="border-b border-line">
          <th className="py-1 font-medium">{index + 1}. {name}</th><td className={`money text-right ${deltaColor(value)}`}>{signedMoney(value)}</td>
        </tr>)}</tbody>
      </table>
      {categories.map(([name, key, pillar]) => {
        const server = list(wire[key])
        const getCost = (line: NonNullable<typeof local>['rows'][number]['before']) =>
          line ? line.costs[pillar] + (pillar === 'labour' ? line.costs.machine : 0) : 0
        const rows = server.length ? server.map((value, index) => {
          const diff = record(value)
          return {
            id: String(index),
            name: label(diff.part_name ?? diff.entity_name ?? diff.entity_id ?? diff.part_id ?? diff.operation) || 'BOM entry',
            status: label(diff.change_type ?? diff.diff_type ?? diff.status) || 'Changed',
            before: amount(diff.old_cost ?? diff.old_total ?? diff.old_value),
            after: amount(diff.new_cost ?? diff.new_total ?? diff.new_value),
            delta: amount(diff.cost_delta ?? diff.total_cost_delta ?? diff.delta),
          }
        }) : (local?.rows ?? []).flatMap((row) => {
          const before = getCost(row.before)
          const after = getCost(row.after)
          return before !== after ? [{
            id: row.id, name: row.name, status: !row.before ? 'Added' : !row.after ? 'Removed' : 'Changed',
            before, after, delta: after - before,
          }] : []
        })
        return (
          <details key={key} className="rounded-lg border border-line p-3">
            <summary className="cursor-pointer text-sm font-medium">{name} drill-down ({rows.length})</summary>
            {rows.length ? <div className="mt-2 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead><tr><th>Entity</th><th>Change</th><th className="text-right">Approved</th><th className="text-right">Proposed</th><th className="text-right">Delta</th></tr></thead>
                <tbody>{rows.map((row) => <tr key={row.id} className="border-t border-line">
                  <td className={`py-1 ${statusStyle(row.status)}`}>{row.name}</td><td className={statusStyle(row.status)}>{row.status}</td>
                  <td className="money text-right">{row.before === undefined ? '—' : usd.format(row.before)}</td>
                  <td className="money text-right">{row.after === undefined ? '—' : usd.format(row.after)}</td>
                  <td className={`money text-right ${deltaColor(row.delta ?? 0)}`}>{row.delta === undefined ? '—' : signedMoney(row.delta)}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="mt-2 text-xs text-product">No cost differences in this category.</p>}
          </details>
        )
      })}
    </Card>
  )
}

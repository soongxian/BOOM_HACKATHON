import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Card } from '@/components/ui'
import { usd } from '@/components/NumberField'
import { calculateBridge, varianceFields } from '@/mock/costing/bridge'
import { label, list, record } from '@/utils/analysisPatches'
import type { Submission } from '@/api/client'
import type { JsonValue } from '@/utils/json'

const signed = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' })
const percent = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' })
const amount = (value: JsonValue | undefined) => typeof value === 'number' && Number.isFinite(value) ? value : undefined
export const deltaColor = (value: number) => value >= 0.005 ? 'text-red-700' : value <= -0.005 ? 'text-green-700' : 'text-product'
export const signedMoney = (value: number) => signed.format(Math.abs(value) < 0.005 ? 0 : value)

function Waterfall({ baseline, proposed, entries }: { baseline: number; proposed: number; entries: [string, number][] }) {
  const [active, setActive] = useState<number | null>(null)
  let cursor = baseline
  const bars = [
    { label: 'Approved', from: 0, to: baseline, change: baseline, total: true },
    ...entries.map(([name, value]) => {
      const from = cursor
      cursor += value
      return { label: name, from, to: cursor, change: value, total: false }
    }),
    { label: 'Proposed', from: 0, to: proposed, change: proposed, total: true },
  ]
  const high = Math.max(1, ...bars.flatMap((bar) => [bar.from, bar.to]))
  const y = (value: number) => 178 - value / high * 125
  const activeBar = active === null ? null : bars[active]

  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold">Cost bridge graph</h3>
      <div className="flex flex-wrap gap-3 text-xs text-product" aria-label="Graph legend">
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-blue-600" />Total</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-red-700" />Increase</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-green-700" />Decrease</span>
      </div>
    </div>
    <div className="rounded-lg border border-line bg-frame/40 p-2">
      <div className="overflow-x-auto">
      <div className="relative min-w-[800px]">
      <svg viewBox="0 0 940 230" className="w-full" role="group" aria-label="Interactive cost bridge from approved to proposed cost">
        {bars.map((bar, index) => {
          const x = 20 + index * 91
          const top = y(Math.max(bar.from, bar.to))
          const bottom = y(Math.min(bar.from, bar.to))
          const color = bar.total ? '#1D4ED8' : bar.change > 0.005 ? '#B91C1C' : bar.change < -0.005 ? '#15803D' : '#94A3B8'
          const value = bar.total ? usd.format(bar.to) : signedMoney(bar.change)
          return <g key={bar.label} role="button" tabIndex={0} aria-label={`${bar.label}: ${value}`}
            onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}
            onClick={() => setActive(index)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setActive(index) } }}
            className="cost-bridge-step cursor-pointer">
            <rect x={x - 8} y="18" width="78" height="203" fill="transparent" />
            {index < bars.length - 1 && <path d={`M${x + 49} ${y(bar.to)}h42`} stroke="#94A3B8" strokeDasharray="4 3" />}
            <text x={x + 25} y={Math.max(38, top - 9)} textAnchor="middle" fontSize="11" fontWeight="600" fill={color}>{value}</text>
            {Math.abs(bar.change) < 0.005 && !bar.total
              ? <path d={`M${x} ${y(bar.to)}h50`} stroke={color} strokeWidth="1" />
              : <rect x={x} y={top} width="50" height={Math.max(4, bottom - top)} rx="3" fill={color} />}
            <text x={x + 25} y="204" textAnchor="middle" fontSize="10" fill="#26374C">{bar.label}</text>
            {active === index && <path d={`M${x + 8} 214h34`} stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" />}
          </g>
        })}
      </svg>
      {activeBar && active !== null && <div role="tooltip" className="pointer-events-none absolute top-1 z-10 w-max max-w-60 -translate-x-1/2 rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-lg"
        style={{ left: `${Math.min(87, Math.max(13, (45 + active * 91) / 940 * 100))}%` }}>
        <span className="font-semibold">{activeBar.label}</span>
        <div className="money mt-0.5">{activeBar.total ? usd.format(activeBar.to) : <>{usd.format(activeBar.from)} → {usd.format(activeBar.to)}</>}</div>
        {!activeBar.total && <div className={`money font-semibold ${deltaColor(activeBar.change)}`}>{signedMoney(activeBar.change)}</div>}
      </div>}
      </div>
      </div>
    </div>
  </div>
}

function statusStyle(status: string) {
  if (/added/i.test(status)) return 'text-blue-700'
  if (/removed|deleted/i.test(status)) return 'text-muted line-through'
  return 'text-amber-800'
}

export default function CostBridgeWorkbench({ submission, audit = false }: { submission: Submission; audit?: boolean }) {
  if (!submission.variance) return null
  const wire = record(submission.variance)
  const local = calculateBridge(submission.request.baseline, submission.request.proposed)
  const old = amount(wire.old_standard_cost ?? wire.baseline_total) ?? local?.old.total
  const next = amount(wire.new_standard_cost ?? wire.proposed_total) ?? local?.next.total
  if (old === undefined || next === undefined) return null
  const delta = amount(wire.cost_delta ?? wire.total_cost_delta ?? wire.delta) ?? next - old
  const inputPct = wire.cost_delta_pct ?? wire.total_cost_delta_pct ?? wire.delta_pct
  const pct = old === 0 ? null : amount(inputPct) ?? delta / old * 100
  const entries = (Object.entries(varianceFields) as [keyof typeof varianceFields, string][])
    .map(([key, name]): [string, number] => [name, amount(wire[key.replace(/_total$/, '')] ?? wire[key]) ?? local?.breakdown[key] ?? 0])
  const categories = [
    ['Material', 'material_diffs', 'material'], ['Routing', 'routing_diffs', 'labour'],
    ['Warehouse', 'warehouse_diffs', 'warehouse'], ['Logistics', 'logistics_diffs', 'logistics'],
  ] as const

  return (
    <Card className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold">Cost bridge</h2>
      {audit && <p className="text-xs text-product">Recorded submission costs and variance values are shown when available. Calculated cost pillars and component drill-downs are reconstructed from the saved BOMs.</p>}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([['Approved cost', usd.format(old)], ['Proposed cost', usd.format(next)], ['Delta', signedMoney(delta)],
          ['Delta %', pct === null ? '—' : percent.format(pct) + '%']] as const).map(([name, value], i) => (
          <div className={`relative rounded-lg border p-3 ${i === 0 ? 'border-slate-200 bg-slate-50' : i === 1 ? 'border-blue-200 bg-blue-50' : delta >= 0.005 ? 'border-red-200 bg-red-50/60' : delta <= -0.005 ? 'border-green-200 bg-green-50/60' : 'border-line bg-frame/40'}`} key={name}>
            {i === 1 && <ArrowRight size={18} aria-hidden="true" className="absolute -left-[17px] top-1/2 z-10 -translate-y-1/2 rounded-full bg-white text-accent" />}
            <dt className="text-xs text-product">{name}</dt><dd className={`money mt-1 text-sm font-semibold ${i >= 2 ? deltaColor(delta) : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <Waterfall baseline={old} proposed={next} entries={entries} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{categories.map(([name, key, pillar]) => {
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
          <section key={key} className="min-w-0 rounded-lg border border-line p-3">
            <h3 className="text-sm font-semibold">{name} <span className="text-xs font-normal text-product">({rows.length})</span></h3>
            {rows.length ? <ul className="mt-2 space-y-2">{rows.map((row) => <li key={row.id} className="border-t border-line pt-2 text-xs">
              <div className="flex items-start justify-between gap-2"><span className={`min-w-0 break-words font-medium ${statusStyle(row.status)}`}>{row.name}</span><span className={`money shrink-0 font-semibold ${deltaColor(row.delta ?? 0)}`}>{row.delta === undefined ? '—' : signedMoney(row.delta)}</span></div>
              <div className="mt-1 text-product">{row.status} · {row.before === undefined ? '—' : usd.format(row.before)} → {row.after === undefined ? '—' : usd.format(row.after)}</div>
            </li>)}</ul> : <p className="mt-2 text-xs text-product">No cost differences.</p>}
          </section>
        )
      })}</div>
    </Card>
  )
}

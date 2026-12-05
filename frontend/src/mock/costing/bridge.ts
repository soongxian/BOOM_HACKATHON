import { costDetails, pillars, type CostLine } from './engine'
import type { BomNode } from '../data/everydayProducts'

export const varianceFields = {
  price_variance_total: 'Price',
  usage_scrap_variance_total: 'Usage / scrap',
  labor_variance_total: 'Labour',
  machine_variance_total: 'Machine',
  warehouse_variance_total: 'Warehouse',
  logistics_variance_total: 'Logistics',
  structural_variance_total: 'Structural',
  reconciliation_residual: 'Reconciliation residual',
} as const

export function calculateBridge(baseline: BomNode, proposed: BomNode) {
  const old = costDetails(baseline)
  const next = costDetails(proposed)
  if (!old || !next) return null

  const oldLines = new Map(old.lines.map((line) => [line.node.part_id, line]))
  const newLines = new Map(next.lines.map((line) => [line.node.part_id, line]))
  const breakdown: Record<keyof typeof varianceFields, number> = {
    price_variance_total: 0, usage_scrap_variance_total: 0, labor_variance_total: 0,
    machine_variance_total: 0, warehouse_variance_total: 0, logistics_variance_total: 0,
    structural_variance_total: 0, reconciliation_residual: 0,
  }
  const sum = (line?: CostLine) => pillars.reduce((total, pillar) => total + (line?.costs[pillar] ?? 0), 0)
  const rows = [...new Set([...oldLines.keys(), ...newLines.keys()])].map((id) => {
    const before = oldLines.get(id)
    const after = newLines.get(id)
    const structural = !before || !after || before.parentId !== after.parentId || before.node.type !== after.node.type
    if (structural) {
      breakdown.structural_variance_total += sum(after) - sum(before)
    } else {
      const priceChange = after.quantity * ((after.node.unit_price ?? 0) - (before.node.unit_price ?? 0))
      breakdown.price_variance_total += priceChange
      breakdown.usage_scrap_variance_total += after.costs.material - before.costs.material - priceChange
      breakdown.labor_variance_total += after.costs.labour - before.costs.labour
      breakdown.machine_variance_total += after.costs.machine - before.costs.machine
      breakdown.warehouse_variance_total += after.costs.warehouse - before.costs.warehouse
      breakdown.logistics_variance_total += after.costs.logistics - before.costs.logistics
    }
    return { id, name: after?.node.part_name ?? before?.node.part_name ?? id, before, after, structural }
  })
  const delta = next.total - old.total
  breakdown.reconciliation_residual = delta - Object.values(breakdown).reduce((sum, value) => sum + value, 0)
  return { old, next, delta, pct: old.total === 0 ? null : delta / old.total * 100, breakdown, rows }
}

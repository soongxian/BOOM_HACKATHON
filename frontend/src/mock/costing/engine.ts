import type { BomNode } from '../data/everydayProducts'

export const pillars = ['material', 'labour', 'machine', 'warehouse', 'logistics'] as const
export type Pillar = typeof pillars[number]
export type CostLine = {
  node: BomNode
  parentId: string | null
  quantity: number
  costs: Record<Pillar, number>
}

export function costDetails(root: BomNode) {
  const totals = { material: 0, labour: 0, machine: 0, warehouse: 0, logistics: 0 }
  const lines: CostLine[] = []
  let valid = true

  function amount(value: number | null, positive = false): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (positive && value === 0)) {
      valid = false
      return 0
    }
    return value
  }

  function visit(node: BomNode, parentQuantity: number, parentId: string | null = null) {
    const per = amount(node.qty_per)
    const scrap = amount(node.scrap_rate)
    const quantity = parentId === null ? 1 : parentQuantity * per * (1 + scrap)
    const price = node.type === 'BUY' ? amount(node.unit_price) : 0
    const costs: Record<Pillar, number> = { material: price, labour: 0, machine: 0, warehouse: 0, logistics: 0 }
    if (node.type === 'MAKE') {
      const lot = amount(node.standard_lot_size, true) || 1
      for (const step of node.routing_steps) {
        costs.labour += (amount(step.setup_minutes) / lot + amount(step.labour_minutes)) / 60
          * amount(step.labour_rate) * amount(step.headcount, true) * (1 + amount(step.labour_overhead))
        costs.machine += amount(step.machine_minutes) / 60 * amount(step.machine_rate)
      }
    }
    const storage = node.warehouse
    if (storage) {
      costs.warehouse += amount(storage.handling_per_unit) + amount(storage.packaging_per_unit)
        + amount(storage.storage_days) / 30 * amount(storage.monthly_storage_per_unit)
    }
    const delivery = node.logistics
    if (delivery) {
      const lot = amount(delivery.shipment_lot_size, true) || 1
      costs.logistics += amount(delivery.freight_per_shipment) / lot
        + price * amount(delivery.duty_rate) + amount(delivery.insurance_per_unit)
    }
    for (const pillar of pillars) {
      costs[pillar] *= quantity
      totals[pillar] += costs[pillar]
    }
    lines.push({ node, parentId, quantity, costs })
    node.children.forEach((child) => visit(child, quantity, node.part_id))
  }

  visit(root, 1)
  const total = pillars.reduce((sum, pillar) => sum + totals[pillar], 0)
  return valid && Number.isFinite(total) ? { total, totals, lines } : null
}

export function estimateCost(root: BomNode): number | null {
  return costDetails(root)?.total ?? null
}

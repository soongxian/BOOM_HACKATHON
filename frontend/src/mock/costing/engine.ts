import type { BomNode } from '../data/everydayProducts'

export function estimateCost(root: BomNode): number | null {
  let total = 0
  let valid = true

  function amount(value: number | null, positive = false): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (positive && value === 0)) {
      valid = false
      return 0
    }
    return value
  }

  function visit(node: BomNode, parentQuantity: number, isRoot = false) {
    const per = amount(node.qty_per)
    const scrap = amount(node.scrap_rate)
    const quantity = isRoot ? 1 : parentQuantity * per * (1 + scrap)
    const price = node.type === 'BUY' ? amount(node.unit_price) : 0
    let cost = price
    if (node.type === 'MAKE') {
      const lot = amount(node.standard_lot_size, true) || 1
      for (const step of node.routing_steps) {
        cost += (amount(step.setup_minutes) / lot + amount(step.labour_minutes)) / 60
          * amount(step.labour_rate) * amount(step.headcount, true) * (1 + amount(step.labour_overhead))
        cost += amount(step.machine_minutes) / 60 * amount(step.machine_rate)
      }
    }
    const storage = node.warehouse
    if (storage) {
      cost += amount(storage.handling_per_unit) + amount(storage.packaging_per_unit)
        + amount(storage.storage_days) / 30 * amount(storage.monthly_storage_per_unit)
    }
    const delivery = node.logistics
    if (delivery) {
      const lot = amount(delivery.shipment_lot_size, true) || 1
      cost += amount(delivery.freight_per_shipment) / lot
        + price * amount(delivery.duty_rate) + amount(delivery.insurance_per_unit)
    }
    total += quantity * cost
    node.children.forEach((child) => visit(child, quantity))
  }

  visit(root, 1, true)
  return valid && Number.isFinite(total) ? total : null
}

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bicycle } from '../src/mock/data/everydayProducts.ts'
import { costDetails } from '../src/mock/costing/engine.ts'
import { toOriginalBom, fromOriginalBom } from '../src/legacyBoom/adapter.js'
import { computeCostRollup } from '../src/legacyBoom/mock/costing/engine.js'

test('original canvas conversion preserves all BOM fields and baseline immutability', () => {
  const snapshot = structuredClone(bicycle)
  assert.deepEqual(fromOriginalBom(toOriginalBom(bicycle)), bicycle)
  assert.deepEqual(bicycle, snapshot)
})
test('original canvas edits map routing, warehouse, logistics and nested parts back', () => {
  const draft = toOriginalBom(bicycle)
  draft.routing_steps[0].run_time_min = 42
  draft.warehouse.storage_rate_per_unit_month = 3
  draft.logistics.freight_mode = 'SEA'
  draft.children[0].unit_price = 60
  const updated = fromOriginalBom(draft)
  assert.equal(updated.routing_steps[0].labour_minutes, 42)
  assert.equal(updated.warehouse.monthly_storage_per_unit, 3)
  assert.equal(updated.logistics.mode, 'SEA')
  assert.equal(updated.children[0].unit_price, 60)
  assert.equal(bicycle.children[0].unit_price, 55)
})
test('original canvas cost preview agrees with the hackathon costing engine', () => {
  const legacy = computeCostRollup(toOriginalBom(bicycle))
  assert.equal(legacy.unit_standard_cost, Math.round(costDetails(bicycle).total * 100) / 100)
})

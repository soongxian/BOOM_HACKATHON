import type { BomNode, RoutingStep } from '../mock/data/everydayProducts'
import type { JsonObject, JsonValue } from './json'

const routingNumbers = [
  'setup_minutes', 'machine_minutes', 'machine_rate', 'labour_minutes', 'labour_rate', 'headcount', 'labour_overhead',
] as const
const storageNumbers = ['storage_days', 'monthly_storage_per_unit', 'handling_per_unit', 'packaging_per_unit'] as const
const deliveryNumbers = ['freight_per_shipment', 'shipment_lot_size', 'duty_rate', 'insurance_per_unit'] as const

export const csvColumns = [
  'parent_id', 'part_id', 'part_name', 'revision', 'type', 'uom', 'qty_per', 'scrap_rate', 'unit_price',
  'standard_lot_size', 'material_spec', 'routing_steps', 'storage_type', ...storageNumbers, 'freight_mode', 'supplier', ...deliveryNumbers,
] as const
const required = ['parent_id', 'part_id', 'part_name', 'type', 'qty_per']

function object(value: JsonValue | undefined, path: string): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(path + ' must be an object.')
  return value
}

function name(value: JsonValue | undefined, path: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(path + ' is required.')
  return value.trim()
}

function numeric(value: JsonValue | undefined, path: string, positiveInteger = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 ||
    (positiveInteger && (!Number.isInteger(value) || value < 1))) {
    throw new Error(path + (positiveInteger ? ' must be a positive whole number.' : ' must be a finite nonnegative number.'))
  }
  return value
}

function numbers<K extends string>(source: JsonObject, keys: readonly K[], path: string, integers: string[] = []) {
  return Object.fromEntries(keys.map((key) => [key, numeric(source[key], path + '.' + key, integers.includes(key))])) as Record<K, number>
}

function validateTree(value: JsonValue): BomNode {
  const ids = new Set<string>()
  function read(input: JsonValue, ancestors: string[]): BomNode {
    const raw = object(input, 'BOM node')
    const id = name(raw.part_id, 'part_id')
    const path = [...ancestors, id].join(' / ')
    if (ancestors.includes(id)) throw new Error('Cycle detected at ' + path + '.')
    if (ids.has(id)) throw new Error('Duplicate part ID ' + id + '. IDs must be unique within a BOM.')
    ids.add(id)
    if (raw.type !== 'MAKE' && raw.type !== 'BUY') throw new Error(path + '.type must be MAKE or BUY.')
    const type = raw.type
    const steps = raw.routing_steps ?? []
    const children = raw.children ?? []
    if (!Array.isArray(steps) || !Array.isArray(children)) throw new Error(path + ' needs arrays for children and routing_steps.')
    const siblingIds = new Set<string>()
    for (const child of children) {
      const childId = name(object(child, path + ' child').part_id, path + ' child part_id')
      if (siblingIds.has(childId)) throw new Error('Duplicate sibling ' + childId + ' under ' + path + '.')
      siblingIds.add(childId)
    }
    const ops = new Set<number>()
    const routing_steps: RoutingStep[] = steps.map((value) => {
      const step = object(value, path + ' routing step')
      const operation = numeric(step.operation, path + ' operation number', true)
      const context = path + ' op ' + operation
      if (ops.has(operation)) throw new Error('Duplicate operation at ' + context + '.')
      ops.add(operation)
      return { operation, description: name(step.description, context + ' description'), ...numbers(step, routingNumbers, context, ['headcount']) }
    })
    const storage = raw.warehouse == null ? null : object(raw.warehouse, path + '.warehouse')
    const delivery = raw.logistics == null ? null : object(raw.logistics, path + '.logistics')
    return {
      part_id: id, part_name: name(raw.part_name, path + '.part_name'), revision: name(raw.revision ?? 'A', path + '.revision'),
      type, uom: name(raw.uom ?? 'PCS', path + '.uom'), qty_per: numeric(raw.qty_per, path + '.qty_per'),
      scrap_rate: numeric(raw.scrap_rate ?? 0, path + '.scrap_rate'),
      unit_price: raw.unit_price == null && type === 'MAKE' ? null : numeric(raw.unit_price, path + '.unit_price'),
      standard_lot_size: raw.standard_lot_size == null && type === 'BUY' ? null : numeric(raw.standard_lot_size, path + '.standard_lot_size', true),
      material_spec: raw.material_spec == null || raw.material_spec === '' ? '' : name(raw.material_spec, path + '.material_spec'),
      children: children.map((child) => read(child, [...ancestors, id])),
      routing_steps,
      warehouse: storage ? { type: name(storage.type, path + '.warehouse.type'), ...numbers(storage, storageNumbers, path + '.warehouse') } : null,
      logistics: delivery ? {
        mode: name(delivery.mode, path + '.logistics.mode'), supplier: name(delivery.supplier, path + '.logistics.supplier'),
        ...numbers(delivery, deliveryNumbers, path + '.logistics', ['shipment_lot_size']),
      } : null,
    }
  }
  return read(value, [])
}

function csvRows(input: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let closed = false
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? '\n'
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (char === ',' || char === '\n') {
      row.push(cell.trim())
      cell = ''
      closed = false
      if (char === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else if (char === '"' && !cell && !closed) quoted = true
    else if (char === '"' || closed) throw new Error('Malformed CSV quoting near record ' + (rows.length + 1) + '.')
    else cell += char
  }
  if (quoted) throw new Error('CSV contains an unclosed quote.')
  return rows
}

function csvTree(text: string) {
  const [headers, ...rows] = csvRows(text)
  if (!headers || !rows.length) throw new Error('CSV must include a header and at least one part.')
  if (new Set(headers).size !== headers.length) throw new Error('CSV contains a duplicate column.')
  for (const key of required) if (!headers.includes(key)) throw new Error('Missing CSV column: ' + key + '.')
  for (const key of headers) if (!(csvColumns as readonly string[]).includes(key)) throw new Error('Unknown CSV column: ' + key + '.')
  type Row = { parent: string; node: JsonObject; children: JsonObject[] }
  const parts = new Map<string, Row>()
  rows.forEach((cells, index) => {
    if (cells.length !== headers.length) throw new Error('CSV record ' + (index + 2) + ' has the wrong number of columns.')
    const row = Object.fromEntries(headers.map((key, i) => [key, cells[i]]))
    const id = name(row.part_id, 'CSV record ' + (index + 2) + ' part_id')
    const parent = row.parent_id
    if (parts.has(id)) throw new Error(parts.get(id)?.parent === parent ? 'Duplicate sibling ' + id + '.' : 'Duplicate part ID ' + id + '.')
    const number = (key: string) => row[key] ? Number(row[key]) : undefined
    const group = (keys: readonly string[]) => Object.fromEntries(keys.map((key) => [key, number(key)]))
    const children: JsonObject[] = []
    let steps: JsonValue = []
    if (row.routing_steps) {
      try { steps = JSON.parse(row.routing_steps) } catch { throw new Error(id + ': routing_steps must be a JSON array in a quoted CSV cell.') }
    }
    const storage = row.storage_type || storageNumbers.some((key) => row[key])
    const delivery = row.freight_mode || row.supplier || deliveryNumbers.some((key) => row[key])
    parts.set(id, { parent, children, node: {
      part_id: id, part_name: row.part_name, type: row.type, revision: row.revision || 'A', uom: row.uom || 'PCS',
      ...group(['qty_per', 'scrap_rate', 'unit_price', 'standard_lot_size']),
      material_spec: row.material_spec, children, routing_steps: steps,
      warehouse: storage ? { type: row.storage_type, ...group(storageNumbers) } : null,
      logistics: delivery ? { mode: row.freight_mode, supplier: row.supplier, ...group(deliveryNumbers) } : null,
    } })
  })
  const checked = new Set<string>()
  for (const [id] of parts) {
    const path = new Set<string>()
    let cursor = id
    while (cursor && !checked.has(cursor)) {
      if (path.has(cursor)) throw new Error('Cycle detected in CSV at part ' + cursor + '.')
      path.add(cursor)
      const part = parts.get(cursor)
      if (!part) throw new Error('Missing parent ' + cursor + ' for part ' + id + '.')
      cursor = part.parent
    }
    for (const member of path) checked.add(member)
  }
  const roots = [...parts.values()].filter(({ parent }) => !parent)
  if (roots.length !== 1) throw new Error('CSV must have exactly one root row with a blank parent_id.')
  for (const { parent, node } of parts.values()) if (parent) parts.get(parent)!.children.push(node)
  return roots[0].node
}

export function parseErpBom(text: string, format: 'JSON' | 'CSV'): BomNode {
  if (!text.trim()) throw new Error('Paste BOM data or choose a file.')
  return validateTree(format === 'JSON' ? JSON.parse(text.replace(/^\uFEFF/, '')) : csvTree(text))
}

export const csvSample = [
  'parent_id,part_id,part_name,type,qty_per,unit_price,standard_lot_size,revision',
  ',DEMO-ASSY,Demo assembly,MAKE,1,,100,A',
  'DEMO-ASSY,DEMO-MODULE,Demo module,MAKE,2,,100,A',
  'DEMO-MODULE,DEMO-BOLT,Demo bolt,BUY,4,0.25,,A',
].join('\n')

export const jsonSample = JSON.stringify(parseErpBom(csvSample, 'CSV'), null, 2)

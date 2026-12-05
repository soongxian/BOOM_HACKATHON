import { useId, useState } from 'react'
import { Button, Label } from '@/components/ui'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { flattenBom } from '@/components/BomBreakdown'
import { parseNonnegative, updatePart } from '@/utils/productInteraction'
import type { BomNode } from '@/mock/data/everydayProducts'
import type { JsonValue } from '@/utils/json'

type Edit = { part_id: string; field: string; value: string | number }

function readEdits(text: string, format: 'JSON' | 'CSV'): JsonValue[] {
  if (format === 'JSON') {
    const rows: JsonValue = JSON.parse(text)
    if (!Array.isArray(rows) || !rows.length) throw new Error('Enter a nonempty JSON array of changes.')
    return rows
  }
  const [header, ...lines] = text.trim().split(/\r?\n/)
  if (header.trim() !== 'part_id,field,value' || !lines.length) throw new Error('Use the CSV header part_id,field,value and add at least one row.')
  return lines.filter((line) => line.trim()).map((line) => {
    const match = /^([^,]+),([^,]+),("(?:[^"]|"")*"|[^",]*)$/.exec(line)
    if (!match) throw new Error('Each CSV row needs three fields. Quote values containing commas.')
    const value = match[3].trim()
    return { part_id: match[1].trim(), field: match[2].trim(), value: value.startsWith('"') ? value.slice(1, -1).replaceAll('""', '"') : value }
  })
}

function importChanges(root: BomNode, rows: JsonValue[]) {
  const parts = new Map(flattenBom(root).map((part) => [part.part_id, part]))
  return rows.reduce<BomNode>((current, row, index) => {
    if (!row || typeof row !== 'object') throw new Error(`Invalid change on row ${index + 1}.`)
    const { part_id, field, value } = row as Partial<Edit>
    const part = typeof part_id === 'string' ? parts.get(part_id) : undefined
    if (!part || (typeof value !== 'string' && typeof value !== 'number')) throw new Error(`Invalid part or value on row ${index + 1}.`)
    if (field === 'material_spec' && typeof value === 'string') {
      return updatePart(current, part.part_id, (node) => ({ ...node, material_spec: value }))
    }
    const numeric = parseNonnegative(String(value))
    const validField = field === 'qty_per' || field === 'scrap_rate' ||
      (field === 'unit_price' && part.type === 'BUY') ||
      (field === 'standard_lot_size' && part.type === 'MAKE' && Number.isInteger(numeric) && (numeric ?? 0) > 0)
    if (!validField || numeric === undefined) throw new Error(`Invalid field or value on row ${index + 1}.`)
    return updatePart(current, part.part_id, (node) => ({ ...node, [field]: numeric }))
  }, root)
}

export function DraftImports({ root, onUpdate }: {
  root: BomNode
  onUpdate: (update: (root: BomNode) => BomNode) => void
}) {
  const [format, setFormat] = useState<'JSON' | 'CSV'>('JSON')
  const [input, setInput] = useState('')
  const [status, setStatus] = useState('')
  const id = useId()
  const example = format === 'JSON'
    ? '[{"part_id":"BIKE-FRAME","field":"unit_price","value":55.50}]'
    : 'part_id,field,value\nBIKE-FRAME,unit_price,55.50'

  function apply() {
    try {
      const rows = readEdits(input, format)
      importChanges(root, rows)
      onUpdate((current) => importChanges(current, rows))
      setStatus(`Applied ${rows.length} draft changes.`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Unable to read changes.')
    }
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id + '-format'}>Import field changes</Label>
      <Select value={format} onValueChange={(value) => { setFormat(value === 'CSV' ? 'CSV' : 'JSON'); setStatus('') }}>
        <SelectTrigger id={id + '-format'} className="w-28"><SelectValue /></SelectTrigger>
        <SelectContent><SelectGroup><SelectItem value="JSON">JSON</SelectItem><SelectItem value="CSV">CSV</SelectItem></SelectGroup></SelectContent>
      </Select>
      <Label htmlFor={id}>Paste {format} changes</Label>
      <textarea id={id} value={input} onChange={(event) => { setInput(event.target.value); setStatus('') }} placeholder={example}
        className="min-h-20 w-full rounded-lg border border-line p-3 font-mono text-xs" />
      <p className="text-xs text-product">Fields: qty_per, scrap_rate (fraction), material_spec, unit_price for BUY, and standard_lot_size for MAKE.</p>
      <div><Button disabled={!input.trim()} onClick={apply}>Import changes</Button></div>
      {status && <p role="status" className="text-xs text-product">{status}</p>}
    </div>
  )
}

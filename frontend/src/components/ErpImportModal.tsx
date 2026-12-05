import { useRef, useState } from 'react'
import { Dialog } from 'radix-ui'
import { Upload, X } from 'lucide-react'
import { Button, Label } from '@/components/ui'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { csvColumns, csvSample, jsonSample, parseErpBom } from '@/utils/erpImport'
import type { BomNode } from '@/mock/data/everydayProducts'

export default function ErpImportModal({ onImport }: { onImport: (baseline: BomNode, proposed: BomNode) => void }) {
  const [open, setOpen] = useState(false)
  const [format, setFormat] = useState<'JSON' | 'CSV'>('JSON')
  const [baseline, setBaseline] = useState('')
  const [proposed, setProposed] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const sampleInput = useRef<HTMLTextAreaElement>(null)
  const sample = format === 'JSON' ? jsonSample : csvSample

  async function readFile(file: File | undefined, setText: (value: string) => void) {
    if (!file) return
    try {
      setText(await file.text())
      setError('')
    } catch {
      setError('Could not read ' + file.name + '. Paste its contents instead.')
    }
  }

  function submit() {
    let side = 'Baseline'
    try {
      const approved = parseErpBom(baseline, format)
      side = 'Proposed'
      const draft = parseErpBom(proposed, format)
      onImport(approved, draft)
      setOpen(false)
      setError('')
      setBaseline('')
      setProposed('')
    } catch (failure) {
      setError(side + ': ' + (failure instanceof Error ? failure.message : 'Invalid BOM.'))
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { setOpen(next); setError(''); setStatus('') }}>
      <Dialog.Trigger asChild><Button><Upload size={16} aria-hidden="true" /> Import ERP BOMs</Button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-slate-950/35" />
        <Dialog.Content className="fixed inset-x-3 top-1/2 z-40 mx-auto max-h-[calc(100dvh-24px)] max-w-3xl -translate-y-1/2 overflow-auto rounded-xl border border-line bg-white p-4 shadow-xl sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Dialog.Title className="font-heading text-xl font-bold">Import ERP BOMs</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-product">Import an approved BOM and a proposed BOM. Both must pass validation before the current draft is replaced.</Dialog.Description>
            </div>
            <Dialog.Close asChild><Button variant="ghost" aria-label="Close ERP import"><X size={18} aria-hidden="true" /></Button></Dialog.Close>
          </div>
          <div className="mt-4 grid gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="erp-format">Format</Label>
              <Select value={format} onValueChange={(value) => { setFormat(value === 'CSV' ? 'CSV' : 'JSON'); setError(''); setStatus('') }}>
                <SelectTrigger id="erp-format" className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent><SelectGroup><SelectItem value="JSON">JSON</SelectItem><SelectItem value="CSV">CSV</SelectItem></SelectGroup></SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ['erp-baseline', 'Baseline BOM', baseline, setBaseline],
                ['erp-proposed', 'Proposed BOM', proposed, setProposed],
              ] as const).map(([id, title, value, setValue]) => (
                <div className="grid min-w-0 gap-1" key={id}>
                  <Label htmlFor={id}>{title}</Label>
                  <textarea id={id} value={value} onChange={(event) => { setValue(event.target.value); setError('') }}
                    className="min-h-32 w-full rounded-lg border border-line p-2 font-mono text-xs" spellCheck={false} />
                  <Label htmlFor={id + '-file'}>Choose {title.toLowerCase()} file</Label>
                  <input id={id + '-file'} type="file" accept={format === 'CSV' ? '.csv,text/csv' : '.json,application/json'}
                    className="max-w-full text-xs" onChange={(event) => { void readFile(event.target.files?.[0], setValue); event.target.value = '' }} />
                </div>
              ))}
            </div>
            <div className="space-y-2 rounded-lg border border-line bg-frame p-3">
              <p className="text-sm font-semibold">{format} sample and format</p>
              <p className="text-xs text-product">{format === 'JSON'
                ? 'Use one root with recursive children. BUY rows need unit_price. MAKE rows need standard_lot_size. IDs must be unique within each BOM.'
                : 'Use one row per part. Leave parent_id blank for the root. Required columns: parent_id, part_id, part_name, type, qty_per. BUY rows need unit_price; MAKE rows need standard_lot_size. Use fractions for scrap and duty. Warehouse and delivery fields are optional groups. For operations, quote a JSON routing_steps array and double internal quotes.'}</p>
              {format === 'CSV' && <p className="break-words font-mono text-xs text-product">{csvColumns.join(', ')}</p>}
              <textarea aria-label={format + ' sample'} readOnly ref={sampleInput} value={sample} className="h-24 w-full rounded border border-line bg-white p-2 font-mono text-xs" />
              <Button onClick={async () => {
                try { await navigator.clipboard.writeText(sample); setStatus('Sample copied.') }
                catch { sampleInput.current?.focus(); sampleInput.current?.select(); setStatus('Sample selected. Use your copy shortcut.') }
              }}>Copy sample</Button>
              {status && <p role="status" className="text-xs">{status}</p>}
            </div>
            {error && <p role="alert" className="break-words text-sm text-red-700">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild><Button>Cancel</Button></Dialog.Close>
              <Button variant="primary" onClick={submit}>Import BOM pair</Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

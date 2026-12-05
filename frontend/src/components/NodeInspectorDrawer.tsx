import { Dialog } from 'radix-ui'
import { X } from 'lucide-react'
import { Button, Input, Label } from '@/components/ui'
import { NumberField } from '@/components/NumberField'
import type { BomNode } from '@/mock/data/everydayProducts'

type Editable = Pick<BomNode, 'qty_per' | 'scrap_rate' | 'unit_price' | 'standard_lot_size' | 'material_spec'>

export default function NodeInspectorDrawer({ node, approved, onChange, onClose, onReset, onRun, submitting }: {
  node: BomNode | undefined
  approved: BomNode | undefined
  onChange: (patch: Partial<Editable>) => void
  onClose: () => void
  onReset: () => void
  onRun: () => void
  submitting: boolean
}) {
  return (
    <Dialog.Root open={Boolean(node)} onOpenChange={(open) => { if (!open) onClose() }}>
      {node && (
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-slate-950/30" />
          <Dialog.Content className="fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-auto border-l border-line bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-heading text-xl font-bold">{node.part_name}</Dialog.Title>
                <Dialog.Description className="text-sm text-product">{node.part_id} · {node.type} · {node.uom} · Rev {node.revision}</Dialog.Description>
              </div>
              <Dialog.Close asChild><Button aria-label="Close inspector" variant="ghost"><X size={18} /></Button></Dialog.Close>
            </div>
            <div className="mt-5 grid gap-4" key={node.part_id}>
              <NumberField label="Quantity per parent" value={node.qty_per} approved={approved?.qty_per}
                onCommit={(qty_per) => onChange({ qty_per })} />
              <NumberField label="Scrap" value={node.scrap_rate} approved={approved?.scrap_rate} percent
                onCommit={(scrap_rate) => onChange({ scrap_rate })} />
              {node.type === 'BUY' ? (
                <NumberField label="Unit price (USD)" value={node.unit_price ?? 0} approved={approved?.unit_price ?? undefined}
                  onCommit={(unit_price) => onChange({ unit_price })} />
              ) : (
                <NumberField label="Standard lot size" value={node.standard_lot_size ?? 0} approved={approved?.standard_lot_size ?? undefined}
                  min={1} integer onCommit={(standard_lot_size) => onChange({ standard_lot_size })} />
              )}
              <div className="grid gap-1">
                <Label htmlFor="technical-material">Material specification</Label>
                <Input key={node.material_spec} id="technical-material" defaultValue={node.material_spec}
                  onBlur={(event) => { if (event.currentTarget.value !== node.material_spec) onChange({ material_spec: event.currentTarget.value }) }} />
                <p className="text-xs text-product">Approved: {approved?.material_spec || 'Unspecified'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={onReset}>Reset node fields</Button>
                <Button variant="primary" onClick={onRun} disabled={submitting}>{submitting ? 'Submitting…' : 'Rerun costing'}</Button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      )}
    </Dialog.Root>
  )
}

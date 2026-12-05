import { useId } from 'react'
import { Input, Label } from '@/components/ui'
import { parseNonnegative } from '@/utils/productInteraction'

export const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 12 })

export function NumberField({ label, value, approved, onCommit, percent = false, min = 0, integer = false }: {
  label: string
  value: number
  approved?: number
  onCommit: (value: number) => void
  percent?: boolean
  min?: number
  integer?: boolean
}) {
  const id = useId()
  const display = (number: number) => percent ? Number((number * 100).toPrecision(15)) : number
  const current = display(value)
  return (
    <div className="grid min-w-0 gap-1">
      <Label htmlFor={id}>{label}{percent && ' (%)'}</Label>
      <Input key={current} id={id} type="number" min={min} step={integer ? 1 : 'any'}
        defaultValue={current} aria-describedby={approved === undefined ? undefined : id + '-approved'}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
        onBlur={(event) => {
          const parsed = parseNonnegative(event.currentTarget.value)
          if (parsed === undefined || parsed < min || (integer && !Number.isInteger(parsed))) {
            event.currentTarget.value = String(current)
            return
          }
          if (parsed !== current) onCommit(percent ? parsed / 100 : parsed)
        }} />
      {approved !== undefined && <p id={id + '-approved'} className="text-xs text-product">Approved: {decimal.format(display(approved))}{percent && '%'}</p>}
    </div>
  )
}

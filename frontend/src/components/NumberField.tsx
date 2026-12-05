import { useId, useState, type ComponentProps } from 'react'
import { Input, Label } from '@/components/ui'
import { parseNonnegative } from '@/utils/productInteraction'

export const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 12 })

function ExactNumberInput({ current, onValue, ...props }: ComponentProps<typeof Input> & {
  current: number
  onValue: (text: string) => number
}) {
  const [text, setText] = useState(String(current))
  return (
    <Input {...props} value={text} onChange={(event) => setText(event.currentTarget.value)}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
      onBlur={(event) => {
        const next = String(onValue(event.currentTarget.value))
        event.currentTarget.value = next
        setText(next)
      }} />
  )
}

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
      <ExactNumberInput key={current} id={id} type="number" min={min} step={integer ? 1 : 'any'}
        current={current} aria-describedby={approved === undefined ? undefined : id + '-approved'}
        onValue={(text) => {
          const parsed = parseNonnegative(text)
          if (parsed === undefined || parsed < min || (integer && !Number.isInteger(parsed))) {
            return current
          }
          if (parsed !== current) onCommit(percent ? parsed / 100 : parsed)
          return parsed
        }} />
      {approved !== undefined && <p id={id + '-approved'} className="text-xs text-product">Approved: {decimal.format(display(approved))}{percent && '%'}</p>}
    </div>
  )
}

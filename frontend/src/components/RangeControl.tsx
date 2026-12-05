import { useEffect, useState, type CSSProperties } from 'react'

type Props = {
  label: string
  value: number
  current?: number | null
  max?: number
  min?: number
  step?: number
  inputStep?: number | 'any'
  format?: (value: number) => string
  prefix?: string
  suffix?: string
  fixedDecimals?: number
  disabled: boolean
  onChange: (value: number) => void
}

export default function RangeControl({ label, value, current, max = 100, min = 0, step = 0.1,
  inputStep = step, format = (number) => String(number), prefix, suffix, fixedDecimals, disabled, onChange }: Props) {
  const upper = Math.max(max, value, current ?? 0, min + step)
  const displayValue = (number: number) => fixedDecimals === undefined ? String(number) : number.toFixed(fixedDecimals)
  const [text, setText] = useState(displayValue(value))
  useEffect(() => setText(displayValue(value)), [value, fixedDecimals])
  function commitText() {
    const number = Number(text)
    if (text.trim() && Number.isFinite(number) && number >= min && (inputStep !== 1 || Number.isInteger(number))) {
      if (number !== value) onChange(number)
      else setText(displayValue(value))
    } else setText(displayValue(value))
  }
  return <div className="touch-range">
    <div className="touch-range-label">
      <span>{label}</span>
      <label className="touch-range-inline-value">
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input type="number" inputMode="decimal" min={min} step={inputStep}
          aria-label={label} value={text} disabled={disabled}
          style={{ width: `${Math.max(2, text.length + 0.5)}ch` }}
          onChange={(event) => setText(event.target.value)} onBlur={commitText}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') { setText(displayValue(value)); event.currentTarget.blur() }
          }} />
        {suffix && <span aria-hidden="true" className="ml-1">{suffix}</span>}
      </label>
    </div>
    <input aria-label={label} type="range" min={min} max={upper} step={step} value={value}
      disabled={disabled} onChange={(event) => onChange(Number(event.target.value))}
      style={{ '--range-progress': `${((value - min) / (upper - min)) * 100}%` } as CSSProperties} />
    <div className="touch-range-ends">
      <span>{format(min)}</span>
      <span>{current != null ? `Current: ${format(current)}` : 'Planning input'}</span>
      <span>{format(upper)}</span>
    </div>
  </div>
}

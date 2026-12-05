import { useState, type ComponentProps, type ReactNode } from 'react'

export default function Disclosure({ label, children, onToggle, ...props }: ComponentProps<'details'> & { label: ReactNode }) {
  const [expanded, setExpanded] = useState(Boolean(props.open))
  return (
    <details {...props} onToggle={(event) => { setExpanded(event.currentTarget.open); onToggle?.(event) }}>
      <summary aria-expanded={expanded} className="cursor-pointer text-sm font-semibold">{label}</summary>
      {children}
    </details>
  )
}

import { useId } from 'react'
import { Check, Layers } from 'lucide-react'
import { Input, Label } from '@/components/ui'
import { materialColor } from '@/components/ProductScene'
import { NumberField, usd } from '@/components/NumberField'
import Disclosure from '@/components/Disclosure'
import type { BomNode } from '@/mock/data/everydayProducts'

const frameMaterials = [
  ['painted steel', 'Coated steel tubing'],
  ['aluminium alloy', 'Lightweight alloy tubing'],
  ['carbon fibre', 'Composite laminate'],
]

const alternatives: Record<string, string[]> = {
  'BIKE-RIM': ['aluminium alloy', 'recycled aluminium'],
  'BIKE-TYRE': ['road rubber', 'recycled rubber blend'],
  'BIKE-SPOKE': ['stainless steel', 'galvanized steel'],
  'BIKE-AXLE': ['steel', 'chromoly steel'],
  'BIKE-BEARING': ['steel', 'hybrid ceramic'],
  'BIKE-BRAKES': ['aluminium alloy', 'forged aluminium'],
  'BIKE-SEAT': ['synthetic leather', 'recycled nylon'],
  'BIKE-GEARS': ['hardened steel', 'nickel-plated steel'],
  'BIKE-CHAIN': ['alloy steel', 'nickel-plated steel'],
  'BIKE-BAR': ['aluminium alloy', 'chromoly steel'],
  'BIKE-GRIPS': ['rubber', 'recycled rubber blend'],
  'BIKE-FORK': ['chromoly steel', 'aluminium alloy'],
  'BIKE-CRANK': ['forged aluminium', 'steel'],
  'BIKE-PEDALS': ['aluminium alloy', 'reinforced nylon'],
}

export default function PartEditor({ part, approved, scenarioMaterial, onChange }: {
  part: BomNode
  approved?: BomNode
  scenarioMaterial?: string
  onChange: (change: Pick<Partial<BomNode>, 'material_spec' | 'unit_price'>) => void
}) {
  const id = useId()
  const price = part.unit_price ?? 0
  const reference = approved?.unit_price ?? 0
  const max = Math.max(reference * 2, 5, price)
  const options = new Map<string, string>(part.part_id === 'BIKE-FRAME'
    ? frameMaterials.map(([name, helper]) => [name, helper])
    : (alternatives[part.part_id] ?? []).map((name) => [name, 'Illustrative supplier option']))
  if (approved?.material_spec && !options.has(approved.material_spec)) options.set(approved.material_spec, 'Approved specification')
  if (scenarioMaterial && !options.has(scenarioMaterial)) options.set(scenarioMaterial, 'Scenario specification')
  if (part.material_spec && !options.has(part.material_spec)) options.set(part.material_spec, 'Draft specification')

  return (
    <section aria-labelledby={id + '-heading'} className="min-w-0 space-y-5 rounded-xl border border-line bg-white p-[23px] font-product">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#315C53]">02 / CONFIGURE YOUR CHANGE</p>
          <h2 id={id + '-heading'} className="mt-1 text-xl font-bold">{part.part_name}</h2>
        </div>
        <Layers size={22} className="shrink-0 text-[#315C53]" aria-hidden="true" />
      </div>
      <fieldset className="min-w-0">
        <legend className="font-semibold">Choose the material</legend>
        <p className="mt-1 text-xs text-product">Current: {approved?.material_spec || (approved ? 'Unspecified' : 'No approved part')}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {[...options].map(([name, helper]) => (
            <button key={name} type="button" aria-pressed={part.material_spec === name}
              onClick={() => onChange({ material_spec: name })}
              className="flex items-start gap-2 rounded-lg border border-line p-2.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-accent aria-pressed:border-[#7898E1] aria-pressed:bg-[#F8FAFF]">
              <span className="mt-0.5 size-4 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: materialColor(name) }} aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words"><span className="block font-semibold">{name}</span><span className="text-product">{helper}</span></span>
              {part.material_spec === name && <Check size={16} className="shrink-0 text-accent" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </fieldset>
      <Disclosure label="Use another material specification" className="rounded-lg border border-line p-3">
        <div className="mt-3 grid gap-1">
          <Label htmlFor={id + '-material'}>Supplier material description</Label>
          <Input key={part.material_spec} id={id + '-material'} defaultValue={part.material_spec}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
            onBlur={(event) => {
              const material_spec = event.currentTarget.value.trim()
              event.currentTarget.value = material_spec
              if (material_spec !== part.material_spec) onChange({ material_spec })
            }} />
        </div>
      </Disclosure>
      <div className="space-y-2 border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={id + '-slider'}>Supplier price per piece</Label>
          <output htmlFor={id + '-slider'} className="money text-sm">{usd.format(price)}</output>
        </div>
        <p className="text-xs text-product">Approved: <span className="money">{approved ? usd.format(reference) : '—'}</span></p>
        <input id={id + '-slider'} type="range" min={0} max={max} step={0.05} value={price}
          aria-valuetext={usd.format(price)} className="w-full accent-accent"
          onChange={(event) => onChange({ unit_price: event.target.valueAsNumber })} />
        <div className="money flex justify-between text-xs text-product"><span>{usd.format(0)}</span><span>{usd.format(max)}</span></div>
        <NumberField label="Enter exact value" value={price} onCommit={(unit_price) => onChange({ unit_price })} />
      </div>
      <p className="text-sm text-product">You enter the quote. AI checks the engineering context after submission. Changing material does not invent a new price or production time.</p>
    </section>
  )
}

import { Badge } from '@/components/ui'
import { flattenBom } from '@/components/BomBreakdown'
import type { BomNode } from '@/mock/data/everydayProducts'

const hotspots = [
  ['BIKE-FRAME', 150, 105],
  ['BIKE-RIM', 40, 132],
  ['BIKE-TYRE', 28, 180],
  ['BIKE-SPOKE', 67, 119],
  ['BIKE-AXLE', 56, 161],
  ['BIKE-BEARING', 91, 149],
  ['BIKE-BRAKES', 258, 100],
  ['BIKE-SEAT', 105, 45],
  ['BIKE-GEARS', 95, 185],
  ['BIKE-CHAIN', 121, 184],
  ['BIKE-BAR', 205, 34],
  ['BIKE-GRIPS', 238, 27],
  ['BIKE-FORK', 228, 120],
  ['BIKE-CRANK', 150, 139],
  ['BIKE-PEDALS', 172, 190],
] as const

export function materialColor(spec: string, fallback = '#56636A') {
  const material = spec.trim().toLowerCase()
  if (!material) return fallback
  if (material.includes('recycled')) return '#698377'
  if (material.includes('aluminium') || material.includes('aluminum')) return '#92A8B5'
  if (material.includes('rubber')) return '#333B3D'
  if (material.includes('painted steel')) return '#98583F'
  let hue = 0
  for (const character of material) hue = (hue * 31 + character.charCodeAt(0)) % 360
  return `hsl(${hue} 23% 43%)`
}

export function BicycleDrawing({ root, compact = false }: { root: BomNode; compact?: boolean }) {
  const nodes = flattenBom(root)
  const finish = (id: string, fallback: string) => materialColor(nodes.find((node) => node.part_id === id)?.material_spec ?? '', fallback)
  const frame = finish('BIKE-FRAME', '#98583F')
  const tyre = finish('BIKE-TYRE', '#333B3D')
  const rim = finish('BIKE-RIM', '#92A8B5')

  return (
    <svg viewBox="0 0 320 232" aria-hidden="true" className={compact ? 'h-auto w-[68px]' : 'block h-auto w-full'} fill="none">
      <ellipse cx="161" cy="207" rx="139" ry="5" fill="#E2E5DD" />
      {[76, 248].map((x) => (
        <g key={x}>
          <circle cx={x} cy="157" r="49" fill="#FCFCFA" stroke={tyre} strokeWidth="7" />
          <circle cx={x} cy="157" r="44" stroke={rim} strokeWidth="3" />
          <circle cx={x} cy="157" r="41" stroke="#D4DDD9" />
          {Array.from({ length: 16 }, (_, index) => {
            const angle = index * Math.PI / 8
            return <line key={index} x1={x + (index % 2 ? 4 : -4)} y1="157"
              x2={x + 42 * Math.cos(angle)} y2={157 + 42 * Math.sin(angle)}
              stroke={finish('BIKE-SPOKE', '#AEBBB9')} strokeWidth=".8" />
          })}
          <circle cx={x} cy="157" r="8" fill="#D7DFDB" stroke={finish('BIKE-BEARING', '#697778')} strokeWidth="2" />
          <path d={`M${x - 7} 157h14`} stroke={finish('BIKE-AXLE', '#56636A')} strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
      <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M76 157 124 92 205 84 213 104 148 160 124 92M76 157l72 3" stroke="#583D34" strokeWidth="9" />
        <path d="M76 157 124 92 205 84 213 104 148 160 124 92M76 157l72 3" stroke={frame} strokeWidth="6" />
        <path d="m126 93 76-8m-73 14 20 54" stroke="white" opacity=".3" strokeWidth="1.5" />
        <path d="M213 104q10 30 35 53" stroke={finish('BIKE-FORK', '#738785')} strokeWidth="6" />
        <path d="m124 92-8-19m89 11-7-24 17-12 15-4" stroke={finish('BIKE-BAR', '#667877')} strokeWidth="4" />
        <path d="m218 48 12-4 6 2" stroke={finish('BIKE-GRIPS', '#343E3D')} strokeWidth="6" />
        <path d="M98 67q11-3 18 0l19 1q0 5-14 7l-20-3z" fill={finish('BIKE-SEAT', '#343E3D')} />
        <path d="M230 48q-40 4-20 42t29 19M223 48q11 35-102 34t-42 25" stroke="#626F6D" strokeWidth="1.2" />
        <path d="M69 111q8-9 15-1m151 2q9-11 17 0m-168-2 2 7m166-5 3 6" stroke={finish('BIKE-BRAKES', '#384442')} strokeWidth="3" />
        <circle cx="76" cy="157" r="11" fill="#C6CFCA" stroke={finish('BIKE-GEARS', '#566764')} strokeWidth="2" />
        <circle cx="76" cy="157" r="6" stroke="#657775" />
        <circle cx="148" cy="160" r="15" fill="#E2E8E4" stroke={finish('BIKE-CRANK', '#465754')} strokeWidth="3" />
        <path d="M76 146 149 145a15 15 0 0 1 0 30l-73-7a11 11 0 0 1 0-22Z" stroke={finish('BIKE-CHAIN', '#566764')} strokeWidth="2" strokeDasharray="2 1" />
        <path d="m135 143 13 17 16 18m-35-35h11m18 35h15" stroke={finish('BIKE-PEDALS', '#384442')} strokeWidth="4" />
      </g>
    </svg>
  )
}

type Props = {
  root: BomNode
  selectedId: string
  onSelect: (id: string) => void
}

export default function ProductScene({ root, selectedId, onSelect }: Props) {
  const parts = flattenBom(root).filter((node) => node.type === 'BUY')
  const selected = parts.find((part) => part.part_id === selectedId)
  return (
    <section className="min-w-0 rounded-xl border border-line bg-white p-[23px] font-product" aria-labelledby="scene-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#315C53]">01 / PICK A PART</p>
          <h2 id="scene-heading" className="mt-1 text-xl font-bold">{root.part_name}</h2>
        </div>
        <Badge>{parts.length} parts</Badge>
      </div>
      <div className="relative mx-auto max-w-[406px] rounded-[14px] bg-[radial-gradient(ellipse_at_center,#F0F1EB,#F8F8F4,#FCFCFA)]">
        <BicycleDrawing root={root} />
        {hotspots.map(([id, x, y], index) => {
          const part = parts.find((node) => node.part_id === id)
          if (!part) return null
          return (
            <button key={id} type="button" aria-label={part.part_name} aria-pressed={selectedId === id}
              onClick={() => onSelect(id)}
              style={{ left: `${x / 320 * 100}%`, top: `${y / 232 * 100}%` }}
              className="group absolute grid size-[clamp(16px,5vw,22px)] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[#A7B3AB] bg-white text-[10px] leading-none font-semibold text-[#43534F] focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315C53] aria-pressed:z-10 aria-pressed:border-[#315C53] aria-pressed:bg-[#315C53] aria-pressed:text-white aria-pressed:ring-4 aria-pressed:ring-[#DCECE4] hover:z-20">
              {index + 1}
              <span aria-hidden="true" className={`pointer-events-none absolute bottom-full mb-1 hidden w-max max-w-28 rounded bg-[#315C53] px-2 py-1 text-center text-xs text-white group-hover:block group-focus-visible:block ${x < 65 ? 'left-0' : x > 250 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>{part.part_name}</span>
            </button>
          )
        })}
      </div>
      {selected && (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm">
          <span aria-hidden="true" className="size-4 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: materialColor(selected.material_spec) }} />
          <span>{selected.part_name} · {selected.material_spec || 'Finish unspecified'}</span>
        </p>
      )}
    </section>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { BomNode } from '@/mock/data/everydayProducts'
import { flattenBom } from '@/utils/productInteraction'
export { flattenBom } from '@/utils/productInteraction'

type Props = {
  root: BomNode
  selectedId: string
  onSelect: (id: string) => void
}

function BomRow({ root, selectedId, onSelect }: Props) {
  const branch = useRef<HTMLDetailsElement>(null)
  const [expanded, setExpanded] = useState(true)
  useEffect(() => {
    const details = branch.current
    if (details && root.children.some((child) => flattenBom(child).some((node) => node.part_id === selectedId))) {
      details.open = true
    }
  }, [root, selectedId])

  const quantity = <span className="shrink-0 font-mono text-xs tabular-nums">×{root.qty_per} {root.uom}</span>

  return (
    <li className="min-w-0">
      {root.children.length ? (
        <details ref={branch} open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
          <summary aria-expanded={expanded} className="cursor-pointer rounded-md px-2 py-2 font-medium focus-visible:outline-2 focus-visible:outline-[#315C53]">
            <span className="ml-1">{root.part_name}</span>
            <span className="ml-2">{quantity}</span>
          </summary>
          <ul className="ml-3 border-l border-[#D6E2DF] pl-2">
            {root.children.map((child) => (
              <BomRow key={child.part_id} root={child} selectedId={selectedId} onSelect={onSelect} />
            ))}
          </ul>
        </details>
      ) : (
        <button type="button" aria-pressed={selectedId === root.part_id}
          onClick={() => onSelect(root.part_id)}
          className="flex w-full flex-wrap items-center justify-between gap-x-2 rounded-md px-2 py-2 text-left hover:bg-[#EAF2EF] focus-visible:outline-2 focus-visible:outline-[#315C53] aria-pressed:bg-[#DFEDE8] aria-pressed:text-[#23483F]">
          <span>{root.part_name}</span>{quantity}
        </button>
      )}
    </li>
  )
}

export default function BomBreakdown(props: Props) {
  return (
    <section className="min-w-0 rounded-xl border border-line bg-white p-[23px] font-product" aria-labelledby="bom-heading">
      <p className="text-xs font-semibold tracking-wide text-[#315C53]">02 / EXPLORE THE BOM</p>
      <h2 id="bom-heading" className="mt-1 mb-4 text-xl font-bold">BOM breakdown</h2>
      <ul className="rounded-xl border border-[#D6E2DF] bg-[#F8FBFA] p-2 text-sm">
        <BomRow {...props} />
      </ul>
    </section>
  )
}

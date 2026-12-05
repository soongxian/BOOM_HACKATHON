import { Settings2, Truck, Warehouse } from 'lucide-react'
import { Button } from '@/components/ui'
import { toOriginalBom } from '@/legacyBoom/adapter.js'
import { productionSteps, type OriginalBom } from '@/legacyBoom/configureSupport'
import type { BomNode } from '@/mock/data/everydayProducts'

const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)

export default function WorkflowOverview({ proposed, onEdit }: { proposed: BomNode; onEdit: () => void }) {
  const product = toOriginalBom(proposed) as OriginalBom
  const operation = productionSteps(product)[0]
  const values = [
    { title: 'Production & labour', icon: Settings2, value: operation ? `${operation.step.run_time_min} min · ${money(operation.step.labor_rate_per_hr)}/hour` : 'No operations' },
    { title: 'Warehouse', icon: Warehouse, value: `${product.warehouse?.storage_days ?? 0} days in storage` },
    { title: 'Delivery', icon: Truck, value: `${money(product.logistics?.freight_cost_per_shipment ?? 0)} / shipment` },
  ]
  return <section className="touch-operations" aria-labelledby="workflow-overview-title">
    <div className="touch-panel-title">
      <div><span className="touch-eyebrow">KEEP THE REAL WORKFLOW</span><h2 id="workflow-overview-title">Production, storage & delivery</h2></div>
      <Button variant="outline" onClick={onEdit}><Settings2 size={15} aria-hidden="true" /> Edit settings</Button>
    </div>
    <div className="touch-operations-grid">
      {values.map(({ title, icon: Icon, value }) => <div key={title} className="rounded-lg border border-line bg-frame/40 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink"><Icon size={16} aria-hidden="true" />{title}</div>
        <p className="mt-1 pl-6 text-sm text-product">{value}</p>
      </div>)}
    </div>
  </section>
}

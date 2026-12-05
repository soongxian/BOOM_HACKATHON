import type { JsonObject } from '@/utils/json'
import * as interaction from './src/utils/productInteraction.js'
import { ProductScene as Scene } from './src/components/ProductScene'
import { BomBreakdown as Breakdown } from './src/components/BomBreakdown'
import { IndustrialFlowCanvas as Canvas } from './src/components/IndustrialFlowCanvas.jsx'

export type Operation = {
  op_seq: number; op_name: string; work_center?: string
  setup_time_min: number; run_time_min: number; machine_time_min: number
  labor_rate_per_hr: number; machine_rate_per_hr: number; labor_headcount: number; labor_overhead_pct: number
}
export type OriginalBom = {
  part_id: string; part_name: string; revision: string; type: 'BUY' | 'MAKE'; uom: string
  qty_per: number; scrap_rate: number; unit_price: number | null; standard_lot_size: number | null
  material_spec: string; children: OriginalBom[]; routing_steps: Operation[]
  warehouse: { storage_type?: string; storage_days: number; storage_rate_per_unit_month?: number; handling_cost_per_unit?: number; packaging_cost_per_unit?: number } | null
  logistics: { freight_mode?: string; origin_region?: string; freight_cost_per_shipment: number; shipment_lot_size: number; customs_duty_pct?: number; insurance_cost_per_unit?: number } | null
}
export type PartRow = { node: OriginalBom; path: number[] }
export type OperationRow = { step: Operation; index: number; path: number[]; name: string }
export type ProductChange = {
  path: number[]; field: string; before: string | number | null | undefined; after: string | number | null | undefined
  name: string; label: string; unit: string; index?: number; section?: 'warehouse' | 'logistics'
}
export const productParts = interaction.productParts as (root: OriginalBom) => PartRow[]
export const productionSteps = interaction.productionSteps as (root: OriginalBom) => OperationRow[]
export const patchProduct = interaction.patchProduct as (root: OriginalBom, path: number[], field: string, value: string | number, index?: number) => OriginalBom
export const productChanges = interaction.productChanges as (baseline: OriginalBom, proposed: OriginalBom) => ProductChange[]
export const materialChoices = interaction.materialChoices as (current: OriginalBom, approved?: OriginalBom) => string[]
export const undoProductChange = interaction.undoProductChange as (root: OriginalBom, change: ProductChange) => OriginalBom
export const ProductScene = Scene
export const BomBreakdown = Breakdown
export type CanvasProps = {
  baseline: OriginalBom; proposed: OriginalBom; onChangeProposed: (root: OriginalBom) => void
  onResetProposed: () => void; mode: string; onRunPipeline?: () => void; submitting: boolean
  onInjectAnomaly?: () => void; onImportPayload: (payload: { baseline: OriginalBom; proposed: OriginalBom }) => void; title: string
  findings?: JsonObject[]; suggestions?: JsonObject[]; pipelineStatus?: string | null; isRunning?: boolean
  onApplySuggestion?: (suggestion: JsonObject) => void
}
export const IndustrialFlowCanvas = Canvas

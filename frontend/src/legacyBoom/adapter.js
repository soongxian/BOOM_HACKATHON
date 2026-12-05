// Translate at the boundary so the copied BOOM components retain their original contract.
const routing = {
  operation: 'op_seq', description: 'op_name', setup_minutes: 'setup_time_min',
  labour_minutes: 'run_time_min', machine_minutes: 'machine_time_min',
  labour_rate: 'labor_rate_per_hr', machine_rate: 'machine_rate_per_hr',
  headcount: 'labor_headcount', labour_overhead: 'labor_overhead_pct',
};
const warehouse = {
  type: 'storage_type', storage_days: 'storage_days', monthly_storage_per_unit: 'storage_rate_per_unit_month',
  handling_per_unit: 'handling_cost_per_unit', packaging_per_unit: 'packaging_cost_per_unit',
};
const logistics = {
  mode: 'freight_mode', supplier: 'origin_region', freight_per_shipment: 'freight_cost_per_shipment',
  shipment_lot_size: 'shipment_lot_size', duty_rate: 'customs_duty_pct', insurance_per_unit: 'insurance_cost_per_unit',
};
function translate(value, fields, toOriginal) {
  if (!value) return null;
  const result = { ...value };
  for (const [modern, original] of Object.entries(fields)) {
    const from = toOriginal ? modern : original;
    const to = toOriginal ? original : modern;
    result[to] = value[from];
    if (from !== to) delete result[from];
  }
  return result;
}
function convert(node, toOriginal) {
  return {
    ...node,
    children: (node.children ?? []).map((child) => convert(child, toOriginal)),
    routing_steps: (node.routing_steps ?? []).map((step) => translate(step, routing, toOriginal)),
    warehouse: translate(node.warehouse, warehouse, toOriginal),
    logistics: translate(node.logistics, logistics, toOriginal),
    standard_lot_size: node.standard_lot_size ?? null,
    unit_price: node.unit_price ?? null,
  };
}
export const toOriginalBom = (node) => convert(node, true);
export const fromOriginalBom = (node) => convert(node, false);

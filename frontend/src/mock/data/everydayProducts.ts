export type RoutingStep = {
  operation: number
  description: string
  setup_minutes: number
  machine_minutes: number
  machine_rate: number
  labour_minutes: number
  labour_rate: number
  headcount: number
  labour_overhead: number
}

export type BomNode = {
  part_id: string
  part_name: string
  revision: string
  type: 'BUY' | 'MAKE'
  uom: 'PCS'
  qty_per: number
  scrap_rate: number
  unit_price: number | null
  standard_lot_size: number | null
  material_spec: string
  children: BomNode[]
  routing_steps: RoutingStep[]
  warehouse: {
    type: 'STANDARD'
    storage_days: number
    monthly_storage_per_unit: number
    handling_per_unit: number
    packaging_per_unit: number
  } | null
  logistics: {
    mode: 'TRUCK'
    supplier: string
    freight_per_shipment: number
    shipment_lot_size: number
    duty_rate: number
    insurance_per_unit: number
  } | null
}

function buy(id: string, name: string, price: number, quantity = 1, material = ''): BomNode {
  return {
    part_id: id, part_name: name, revision: 'A', type: 'BUY', uom: 'PCS',
    qty_per: quantity, scrap_rate: 0, unit_price: price, standard_lot_size: null,
    material_spec: material, children: [], routing_steps: [], warehouse: null, logistics: null,
  }
}

function make(id: string, name: string, quantity: number, children: BomNode[], routing: RoutingStep[]): BomNode {
  return {
    ...buy(id, name, 0, quantity),
    type: 'MAKE', unit_price: null, standard_lot_size: 100, children, routing_steps: routing,
  }
}

function operation(number: number, description: string, minutes: number): RoutingStep {
  return {
    operation: number, description, labour_minutes: minutes, setup_minutes: 0,
    machine_minutes: 0, machine_rate: 0, labour_rate: 24, headcount: 1, labour_overhead: 0.1,
  }
}

export const bicycle: BomNode = {
  ...make('BICYCLE', 'City bicycle', 1, [
    buy('BIKE-FRAME', 'Bicycle frame', 55, 1, 'painted steel'),
    make('BIKE-WHEEL-ASSY', 'Wheel assembly', 2, [
      buy('BIKE-RIM', 'Rim', 6, 1, 'aluminium'),
      buy('BIKE-TYRE', 'Tyre', 6, 1, 'road rubber'),
      buy('BIKE-SPOKE', 'Spoke', 0.15, 32, 'stainless steel'),
      make('BIKE-HUB', 'Wheel hub', 1, [
        buy('BIKE-AXLE', 'Hub axle', 2, 1, 'steel'),
        buy('BIKE-BEARING', 'Sealed bearing', 0.60, 2, 'steel'),
      ], [operation(10, 'Press bearings onto hub axle', 1)]),
    ], [operation(10, 'Lace spokes, true rim and fit tyre', 5)]),
    buy('BIKE-BRAKES', 'Brake set', 15),
    buy('BIKE-SEAT', 'Saddle', 10),
    buy('BIKE-GEARS', 'Rear gear cassette', 18),
    buy('BIKE-CHAIN', 'Drive chain', 8),
    buy('BIKE-BAR', 'Handlebar and stem', 14),
    buy('BIKE-GRIPS', 'Handlebar grip pair', 4),
    buy('BIKE-FORK', 'Front fork', 24),
    buy('BIKE-CRANK', 'Crankset', 17),
    buy('BIKE-PEDALS', 'Platform pedal pair', 9),
  ], [
    operation(10, 'Fit finished wheels, drivetrain and brakes to frame', 18),
    operation(20, 'Check brakes, test ride and pack', 10),
  ]),
  warehouse: {
    type: 'STANDARD', storage_days: 7, monthly_storage_per_unit: 1.50,
    handling_per_unit: 0.50, packaging_per_unit: 1,
  },
  logistics: {
    mode: 'TRUCK', supplier: 'Local supplier', freight_per_shipment: 200,
    shipment_lot_size: 100, duty_rate: 0, insurance_per_unit: 0.10,
  },
}

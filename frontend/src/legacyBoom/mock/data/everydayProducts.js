// Illustrative manufacturing costs, not retail prices or supplier quotations.
const part = (id, name, price, specification, quantity = 1) => ({
  part_id: id, part_name: name, revision: "Rev A", type: "BUY", uom: "PCS",
  qty_per: quantity, scrap_rate: 0, unit_price: price, material_spec: specification,
});
const operation = (sequence, name, minutes, center = "Assembly") => ({
  op_seq: sequence, op_name: name, work_center: center,
  setup_time_min: 0, run_time_min: minutes, machine_time_min: 0,
  labor_rate_per_hr: 24, machine_rate_per_hr: 0, labor_headcount: 1, labor_overhead_pct: 0.1,
});
function assembly(id, name, quantity, children, task, minutes) {
  return {
    part_id: id, part_name: name, revision: "Rev A", type: "MAKE", uom: "PCS",
    qty_per: quantity, scrap_rate: 0, standard_lot_size: 100, children,
    routing_steps: [operation(10, task, minutes)],
  };
}
function scenario(id, name, summary, components, operations, modify) {
  const baseline = {
    part_id: id, part_name: name, revision: "Rev A", type: "MAKE", uom: "PCS",
    qty_per: 1, scrap_rate: 0, standard_lot_size: 100, children: components, routing_steps: operations,
    warehouse: { storage_type: "STANDARD", storage_days: 7, storage_rate_per_unit_month: 1.5, handling_cost_per_unit: 0.5, packaging_cost_per_unit: 1 },
    logistics: { freight_mode: "TRUCK", origin_region: "Local supplier", freight_cost_per_shipment: 200, shipment_lot_size: 100, customs_duty_pct: 0, insurance_cost_per_unit: 0.1 },
  };
  const proposed = structuredClone(baseline);
  proposed.revision = "Rev B";
  modify(proposed);
  return { scenario_id: `everyday-${id.toLowerCase()}`, short_label: name, title: `${name} — product change review`,
    summary, expected_outcome: "COST_REVIEW", submitted_by: "Product engineering team", department: "Manufacturing",
    change_notes: `${summary} Illustrative example specifications and manufacturing costs in USD.`, baseline, proposed };
}

export const PRODUCT_EXAMPLES = [
  scenario("BICYCLE", "City bicycle", "Try a lighter aluminium frame: the frame costs more, but assembly takes less time.", [
    part("BIKE-FRAME", "Bicycle frame", 55, "Painted steel bicycle frame"),
    assembly("BIKE-WHEEL-ASSY", "Wheel assembly", 2, [
      part("BIKE-RIM", "Rim", 6, "Aluminium rim"),
      part("BIKE-TYRE", "Tyre", 6, "Road rubber tyre"),
      part("BIKE-SPOKE", "Spoke", 0.15, "Stainless steel spoke", 32),
      assembly("BIKE-HUB", "Wheel hub", 1, [
        part("BIKE-AXLE", "Hub axle", 2, "Steel axle"),
        part("BIKE-BEARING", "Sealed bearing", 0.60, "Steel cartridge bearing", 2),
      ], "Press bearings onto hub axle", 1),
    ], "Lace spokes, true rim and fit tyre", 5),
    part("BIKE-BRAKES", "Brake set", 15, "Steel rim brakes"),
    part("BIKE-SEAT", "Saddle", 10, "Foam padded saddle with synthetic leather cover"),
    part("BIKE-GEARS", "Rear gear cassette", 18, "7-speed nickel-plated steel cassette"),
    part("BIKE-CHAIN", "Drive chain", 8, "Steel roller chain"),
    part("BIKE-BAR", "Handlebar and stem", 14, "Brushed aluminium riser bar"),
    part("BIKE-GRIPS", "Handlebar grip pair", 4, "Textured rubber grips"),
    part("BIKE-FORK", "Front fork", 24, "Painted steel fork"),
    part("BIKE-CRANK", "Crankset", 17, "Forged aluminium crankset"),
    part("BIKE-PEDALS", "Platform pedal pair", 9, "Nylon platform pedals"),
  ], [operation(10, "Fit finished wheels, drivetrain and brakes to frame", 18), operation(20, "Check brakes, test ride and pack", 10, "Quality check")], p => {
    p.children[0].material_spec = "Aluminium alloy bicycle frame";
    p.children[0].unit_price = 65;
    p.routing_steps[0].run_time_min = 12;
  }),
  scenario("CHAIR", "Office chair", "A cheaper fabric saves on the seat, but fitting it takes longer. Check the full cost before choosing it.", [
    part("CHAIR-SEAT", "Seat upholstery", 40, "Woven polyester upholstery"),
    part("CHAIR-FRAME", "Chair frame", 30, "Powder-coated steel frame"),
    part("CHAIR-CUSHION", "Seat cushion", 15, "High-density polyurethane foam"),
    assembly("CHAIR-BASE", "Rolling base", 1, [
      assembly("CHAIR-CASTER", "Swivel caster", 5, [
        part("CHAIR-WHEELS", "Caster wheel", 0.75, "Nylon caster wheels"),
        part("CHAIR-STEM", "Caster stem", 0.25, "Zinc-plated steel stem"),
      ], "Press stem into caster", 0.2),
    ], "Fit casters to base", 1),
  ], [operation(10, "Fit upholstery and attach rolling base", 8), operation(20, "Check stability and pack", 4, "Quality check")], p => {
    p.children[0].material_spec = "Recycled polyester upholstery";
    p.children[0].unit_price = 35;
    p.routing_steps[0].run_time_min = 22;
  }),
  scenario("LUGGAGE", "Travel suitcase", "Upgrade the shell for better impact resistance, then compare the higher material price and extra delivery cost.", [
    part("CASE-SHELL", "Suitcase shell", 22, "ABS plastic hard shell"),
    assembly("CASE-UNDERCARRIAGE", "Rolling base", 1, [
      assembly("CASE-SPINNER", "Spinner module", 4, [
        part("CASE-WHEELS", "Spinner wheel", 1.50, "Polyurethane spinner wheels"),
        part("CASE-AXLE", "Wheel axle", 0.50, "Zinc-plated steel axle"),
      ], "Seat axle in wheel", 0.25),
    ], "Install spinner modules", 1),
    part("CASE-HANDLE", "Pull handle", 6, "Telescopic aluminium handle"),
    part("CASE-LINING", "Lining and zip", 5, "Polyester lining with nylon zip"),
  ], [operation(10, "Fit lining, rolling base and handle", 13), operation(20, "Check zip and wheels, then pack", 5, "Quality check")], p => {
    p.children[0].material_spec = "Polycarbonate hard shell";
    p.children[0].unit_price = 28;
    p.logistics.freight_cost_per_shipment = 260;
  }),
  scenario("TABLE", "Work table", "Switch the tabletop to plywood. Compare material cost, finishing time and space in the warehouse.", [
    part("TABLE-TOP", "Tabletop", 45, "Laminated medium-density fibreboard"),
    assembly("TABLE-BASE", "Table underframe", 1, [
      assembly("TABLE-LEG-UNIT", "Leg assembly", 4, [
        part("TABLE-LEGS", "Leg post", 6.25, "Powder-coated steel legs"),
        part("TABLE-FIXINGS", "Mounting bracket and screws", 1.25, "Zinc-plated steel fasteners"),
      ], "Attach mounting bracket", 0.5),
    ], "Align leg assemblies", 1),
  ], [operation(10, "Cut and finish tabletop edges", 8, "Woodworking"), operation(20, "Attach underframe, inspect and pack", 7)], p => {
    p.children[0].material_spec = "Birch plywood tabletop";
    p.children[0].unit_price = 50;
    p.routing_steps[0].run_time_min = 6;
    p.warehouse.storage_days = 5;
  }),
  scenario("FAN", "Desk fan", "Use a more efficient motor. Review the higher purchase price and the reduced assembly time.", [
    part("FAN-MOTOR", "Electric motor", 18, "Standard copper-wound electric motor"),
    assembly("FAN-HEAD", "Fan head", 1, [
      assembly("FAN-IMPELLER", "Impeller", 1, [
        part("FAN-BLADES", "Blade", 1.25, "Balanced polypropylene blades", 4),
        part("FAN-CAP", "Blade retaining cap", 1, "Nylon retaining cap"),
      ], "Balance blades on hub", 1),
      part("FAN-GRILLE", "Safety grille", 5, "Coated steel wire safety grille"),
    ], "Fit guard over impeller", 1),
    part("FAN-HOUSING", "Motor housing", 4, "Flame-retardant ABS housing"),
  ], [operation(10, "Fit motor and assembled fan head", 6), operation(20, "Electrical safety test and pack", 3, "Electrical testing")], p => {
    p.children[0].material_spec = "High-efficiency copper-wound motor";
    p.children[0].unit_price = 21;
    p.routing_steps[0].run_time_min = 4;
  }),
  scenario("BACKPACK", "Everyday backpack", "Choose recycled fabric and combine deliveries. See whether freight savings offset the material upgrade.", [
    part("BAG-FABRIC", "Outer fabric", 9, "Woven polyester fabric"),
    assembly("BAG-HARNESS", "Shoulder harness", 1, [
      assembly("BAG-STRAP-UNIT", "Shoulder strap", 2, [
        part("BAG-STRAPS", "Strap webbing", 1.50, "Polyester webbing"),
        part("BAG-PAD", "Strap padding", 0.50, "Polyurethane foam insert"),
      ], "Stitch padding into strap", 1),
    ], "Secure shoulder straps", 1),
    part("BAG-ZIP", "Zip and buckles", 3, "Nylon zip with acetal buckles"),
    part("BAG-LINING", "Inner lining", 2, "Lightweight polyester lining"),
  ], [operation(10, "Cut fabric and sew panels", 18, "Sewing"), operation(20, "Attach harness, inspect and pack", 4)], p => {
    p.children[0].material_spec = "Recycled polyester fabric";
    p.children[0].unit_price = 10;
    p.logistics.shipment_lot_size = 200;
  }),
];

const bicycle = PRODUCT_EXAMPLES[0];
function bicycleCase(id, label, summary, outcome, customize) {
  const baseline = structuredClone(bicycle.baseline);
  const proposed = structuredClone(baseline);
  proposed.revision = "Rev B";
  customize(proposed);
  return {
    ...bicycle, scenario_id: id, short_label: label, title: label,
    summary, change_notes: summary, expected_outcome: outcome, baseline, proposed,
  };
}
export const EVERYDAY_SCENARIOS = [
  bicycleCase("bicycle-data-check", "Data check issue",
    "A negative bearing quantity should stop the first data check.",
    "BLOCKED_HARD_RULE", p => { p.children[1].children[3].children[1].qty_per = -2; }),
  bicycleCase("bicycle-engineering-check", "Engineering safety issue",
    "Replace the load-bearing frame with non-structural cardboard explicitly rated for display use only. Engineering review should flag the unsafe specification.",
    "BLOCKED_AI_SEMANTIC", p => { p.children[0].material_spec = "Non-structural cardboard display frame. Display use only; cannot carry a rider. Proposed for a road bicycle carrying a 100 kg rider."; }),
  bicycleCase("bicycle-cost-review", "Hidden cost increase",
    "The frame quote saves $5, but assembly time rises from 18 to 60 minutes. The full cost calculation exposes the higher total.",
    "COST_REVIEW", p => { p.children[0].unit_price -= 5; p.routing_steps[0].run_time_min = 60; }),
  bicycleCase("bicycle-investigation", "Freight cost spike",
    "Freight rises from $200 to $4,000 per 100 bicycles. AI investigation should explain the $38 increase per bicycle.",
    "VARIANCE_SPIKE", p => { p.logistics.freight_cost_per_shipment = 4000; }),
  bicycleCase("bicycle-approved", "Routine change",
    "A routine $0.50 frame quote increase with the engineering specification unchanged.",
    "CLEAN_PASS", p => { p.children[0].unit_price += 0.5; }),
  bicycleCase("bicycle-custom", "Customize your bicycle",
    "Start from the approved bicycle. Choose your own materials, quotes and manufacturing settings.",
    "CUSTOM", () => {}),
];

export function productParts(root) {
  const rows = [];
  function visit(node, path = []) {
    if (!node) return;
    if (node.type === "BUY") rows.push({ node, path });
    (node.children ?? []).forEach((child, index) =>
      visit(child, [...path, index]),
    );
  }
  visit(root);
  return rows;
}

export function productionSteps(root) {
  const rows = [];
  function visit(node, path = []) {
    if (!node) return;
    (node.routing_steps ?? []).forEach((step, index) =>
      rows.push({ step, index, path, name: node.part_name }),
    );
    (node.children ?? []).forEach((child, index) =>
      visit(child, [...path, index]),
    );
  }
  visit(root);
  return rows;
}

export function patchProduct(root, path, field, value, operationIndex) {
  const copy = structuredClone(root);
  let node = copy;
  for (const index of path) node = node.children[index];
  if (operationIndex === undefined) node[field] = value;
  else node.routing_steps[operationIndex][field] = value;
  return copy;
}

const materials = {
  "CHAIR-STEM": ["Zinc-plated steel stem", "Stainless steel stem"],
  "CASE-AXLE": ["Zinc-plated steel axle", "Titanium axle"],
  "FAN-CAP": ["Nylon retaining cap", "Aluminium retaining cap"],
  "BAG-PAD": ["Polyurethane foam insert", "Latex foam insert"],
  "CHAIR-SEAT": [
    "Woven polyester upholstery",
    "Recycled polyester upholstery",
    "PU synthetic leather upholstery",
  ],
  "CHAIR-FRAME": ["Powder-coated steel frame", "Aluminium alloy frame"],
  "CHAIR-CUSHION": [
    "High-density polyurethane foam",
    "Recycled polyurethane foam",
    "Latex foam cushion",
  ],
  "CHAIR-WHEELS": [
    "Nylon caster wheels",
    "Polyurethane caster wheels",
    "Rubber caster wheels",
  ],
  "BIKE-BAR": ["Brushed aluminium riser bar","Black steel riser bar"],
  "BIKE-GRIPS": ["Textured rubber grips","Natural cork grips"],
  "BIKE-FORK": ["Painted steel fork","Brushed aluminium fork"],
  "BIKE-CRANK": ["Forged aluminium crankset","Black steel crankset"],
  "BIKE-PEDALS": ["Nylon platform pedals","Aluminium platform pedals"],
  "BIKE-GEARS": ["7-speed nickel-plated steel cassette", "9-speed black steel cassette", "11-speed titanium cassette"],
  "BIKE-CHAIN": ["Steel roller chain", "Gold titanium-nitride coated chain"],
  "BIKE-FRAME": [
    "Painted steel bicycle frame",
    "Aluminium alloy bicycle frame",
    "Carbon fibre bicycle frame",
  ],
  "BIKE-RIM": ["Aluminium rim", "Carbon fibre rim"],
  "BIKE-TYRE": ["Road rubber tyre", "Tan-wall rubber tyre"],
  "BIKE-SPOKE": ["Stainless steel spoke", "Black steel spoke"],
  "BIKE-AXLE": ["Steel axle", "Titanium axle"],
  "BIKE-BEARING": ["Steel cartridge bearing", "Ceramic cartridge bearing"],
  "BIKE-WHEELS": [
    "Aluminium rims with rubber tyres",
    "Double-wall aluminium rims with rubber tyres",
  ],
  "BIKE-BRAKES": ["Steel rim brakes", "Mechanical disc brakes"],
  "BIKE-SEAT": [
    "Foam padded saddle with synthetic leather cover",
    "Gel padded saddle with synthetic leather cover",
  ],
  "CASE-SHELL": [
    "ABS plastic hard shell",
    "Polycarbonate hard shell",
    "Recycled polypropylene hard shell",
  ],
  "CASE-WHEELS": ["Polyurethane spinner wheels", "Rubber spinner wheels"],
  "CASE-HANDLE": ["Telescopic aluminium handle", "Telescopic steel handle"],
  "CASE-LINING": [
    "Polyester lining with nylon zip",
    "Recycled polyester lining with nylon zip",
  ],
  "TABLE-TOP": [
    "Laminated medium-density fibreboard",
    "Birch plywood tabletop",
    "Solid rubberwood tabletop",
  ],
  "TABLE-LEGS": [
    "Powder-coated steel legs",
    "Aluminium alloy legs",
    "Solid wood legs",
  ],
  "TABLE-FIXINGS": ["Zinc-plated steel fasteners", "Stainless steel fasteners"],
  "FAN-MOTOR": [
    "Standard copper-wound electric motor",
    "High-efficiency copper-wound motor",
    "Aluminium-wound electric motor",
  ],
  "FAN-BLADES": [
    "Balanced polypropylene blades",
    "ABS plastic blades",
    "Aluminium alloy blades",
  ],
  "FAN-GRILLE": [
    "Coated steel wire safety grille",
    "Stainless steel safety grille",
  ],
  "FAN-HOUSING": [
    "Flame-retardant ABS housing",
    "Flame-retardant polycarbonate housing",
  ],
  "BAG-FABRIC": [
    "Woven polyester fabric",
    "Recycled polyester fabric",
    "Nylon ripstop fabric",
  ],
  "BAG-STRAPS": [
    "Polyester webbing",
    "Recycled polyester webbing",
  ],
  "BAG-ZIP": ["Nylon zip with acetal buckles", "Metal zip with acetal buckles"],
  "BAG-LINING": ["Lightweight polyester lining", "Recycled polyester lining"],
};
export function materialChoices(current, approved) {
  return [
    ...new Set(
      [
        approved?.material_spec,
        ...(materials[current?.part_id] ?? []),
        current?.material_spec,
      ].filter(Boolean),
    ),
  ];
}

export function productChanges(baseline, proposed) {
  if (!baseline || !proposed) return [];
  const rows = [],
    oldParts = productParts(baseline);
  function record(
    path,
    field,
    before,
    after,
    name,
    label,
    unit = "",
    index,
    section,
  ) {
    if ((before ?? "") !== (after ?? ""))
      rows.push({
        path,
        field,
        before,
        after,
        name,
        label,
        unit,
        index,
        section,
      });
  }
  for (const row of productParts(proposed)) {
    const old = oldParts.find(
      (p) =>
        p.path.join() === row.path.join() &&
        p.node.part_id === row.node.part_id,
    );
    if (!old) continue;
    for (const [field, label, unit] of [
      ["material_spec", "Material", ""],
      ["unit_price", "Supplier price", "USD"],
      ["scrap_rate", "Waste allowance", "%"],
    ]) {
      record(
        row.path,
        field,
        old.node[field],
        row.node[field],
        row.node.part_name,
        label,
        unit,
      );
    }
  }
  const oldOperations = productionSteps(baseline);
  for (const row of productionSteps(proposed)) {
    const old = oldOperations.find(
      (p) =>
        p.path.join() === row.path.join() && p.step.op_seq === row.step.op_seq,
    );
    if (!old) continue;
    for (const [field, label, unit] of [
      ["run_time_min", "Run time", "min"],
      ["labor_rate_per_hr", "Labour rate", "USD/hr"],
    ]) {
      record(
        row.path,
        field,
        old.step[field],
        row.step[field],
        row.step.op_name,
        label,
        unit,
        row.index,
      );
    }
  }
  for (const [section, field, label, unit] of [
    ["warehouse", "storage_days", "Inventory holding", "days"],
    ["logistics", "freight_cost_per_shipment", "Freight per shipment", "USD"],
    ["logistics", "shipment_lot_size", "Shipment capacity", "units"],
  ]) {
    record(
      [],
      field,
      baseline[section]?.[field],
      proposed[section]?.[field],
      section === "warehouse" ? "Warehouse" : "Delivery",
      label,
      unit,
      undefined,
      section,
    );
  }
  return rows;
}

export function undoProductChange(root, change) {
  if (change.section) {
    const copy = structuredClone(root);
    copy[change.section][change.field] = change.before;
    return copy;
  }
  return patchProduct(
    root,
    change.path,
    change.field,
    change.before,
    change.index,
  );
}

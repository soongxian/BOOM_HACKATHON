import { EVERYDAY_SCENARIOS } from "./everydayProducts.js";

const FG100_LEGACY_BASELINE = {
  part_id: "FG-100",
  part_name: "Industrial Sensor Module",
  revision: "Rev A",
  type: "MAKE",
  uom: "PCS",
  qty_per: 1,
  scrap_rate: 0,
  standard_lot_size: 100,
  material_spec: "IP67 Die-Cast Industrial Grade",
  children: [
    {
      part_id: "SA-200",
      part_name: "Main Control PCBA Sub-Assembly",
      revision: "Rev A",
      type: "MAKE",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0,
      standard_lot_size: 100,
      material_spec: "FR-4 Lead-Free RoHS",
      children: [
        {
          part_id: "BP-301",
          part_name: "ARM Cortex-M4 MCU Chip",
          revision: "Rev A",
          type: "BUY",
          uom: "PCS",
          qty_per: 1,
          scrap_rate: 0.02,
          unit_price: 10,
          material_spec: "Industrial Temp -40C to 85C",
        },
        {
          part_id: "BP-302",
          part_name: "MLCC Capacitor Pack",
          revision: "Rev A",
          type: "BUY",
          uom: "PCS",
          qty_per: 4,
          scrap_rate: 0.05,
          unit_price: 0.5,
          material_spec: "X7R Ceramic 50V",
        },
      ],
      routing_steps: [
        {
          op_seq: 10,
          op_name: "SMT Placement & Reflow",
          work_center: "WC-SMT-01",
          setup_time_min: 60,
          run_time_min: 6,
          machine_time_min: 6,
          labor_rate_per_hr: 30,
          machine_rate_per_hr: 60,
        },
      ],
    },
    {
      part_id: "BP-303",
      part_name: "CNC Aluminum Housing",
      revision: "Rev A",
      type: "BUY",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0,
      unit_price: 12,
      material_spec: "6061-T6 Anodized Aluminum",
    },
  ],
  routing_steps: [
    {
      op_seq: 10,
      op_name: "Final Assembly & Sealing",
      work_center: "WC-ASM-02",
      setup_time_min: 30,
      run_time_min: 12,
      machine_time_min: 0,
      labor_rate_per_hr: 30,
      machine_rate_per_hr: 0,
    },
  ],
};

const FG100_LEGACY_PROPOSED_REV_B = {
  part_id: "FG-100",
  part_name: "Industrial Sensor Module",
  revision: "Rev B",
  type: "MAKE",
  uom: "PCS",
  qty_per: 1,
  scrap_rate: 0,
  standard_lot_size: 100,
  material_spec: "IP67 Die-Cast Industrial Grade",
  notes:
    "ECO-2026-418: Upgraded MCU to extended-temp supplier SKU and added mandatory 6-min Burn-In QC chamber operation.",
  children: [
    {
      part_id: "SA-200",
      part_name: "Main Control PCBA Sub-Assembly",
      revision: "Rev B",
      type: "MAKE",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0,
      standard_lot_size: 100,
      material_spec: "FR-4 Lead-Free RoHS",
      children: [
        {
          part_id: "BP-301",
          part_name: "ARM Cortex-M4 MCU Chip",
          revision: "Rev B",
          type: "BUY",
          uom: "PCS",
          qty_per: 1,
          scrap_rate: 0.02,
          unit_price: 15,
          material_spec: "Automotive AEC-Q100 -40C to 125C",
          notes:
            "Primary vendor discontinued Rev A silicon; dual-source automotive-grade SKU quoted at $15.00.",
        },
        {
          part_id: "BP-302",
          part_name: "MLCC Capacitor Pack",
          revision: "Rev A",
          type: "BUY",
          uom: "PCS",
          qty_per: 4,
          scrap_rate: 0.05,
          unit_price: 0.5,
          material_spec: "X7R Ceramic 50V",
        },
      ],
      routing_steps: [
        {
          op_seq: 10,
          op_name: "SMT Placement & Reflow",
          work_center: "WC-SMT-01",
          setup_time_min: 60,
          run_time_min: 6,
          machine_time_min: 6,
          labor_rate_per_hr: 30,
          machine_rate_per_hr: 60,
        },
      ],
    },
    {
      part_id: "BP-303",
      part_name: "CNC Aluminum Housing",
      revision: "Rev A",
      type: "BUY",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0,
      unit_price: 12,
      material_spec: "6061-T6 Anodized Aluminum",
    },
  ],
  routing_steps: [
    {
      op_seq: 10,
      op_name: "Final Assembly & Sealing",
      work_center: "WC-ASM-02",
      setup_time_min: 30,
      run_time_min: 12,
      machine_time_min: 0,
      labor_rate_per_hr: 30,
      machine_rate_per_hr: 0,
    },
    {
      op_seq: 20,
      op_name: "Burn-In QC Test",
      work_center: "WC-QC-04",
      setup_time_min: 0,
      run_time_min: 6,
      machine_time_min: 6,
      labor_rate_per_hr: 30,
      machine_rate_per_hr: 30,
      notes: "Added per customer reliability mandate CAPA-089.",
    },
  ],
};

const FG100_BASELINE = structuredClone(FG100_LEGACY_BASELINE);
FG100_BASELINE.warehouse = {
  storage_type: "ESD_CONTROLLED",
  storage_days: 7,
  storage_rate_per_unit_month: 1.5,
  handling_cost_per_unit: 0.9,
  packaging_cost_per_unit: 0.65,
};
FG100_BASELINE.logistics = {
  freight_mode: "SEA",
  origin_region: "Shenzhen, CN",
  freight_cost_per_shipment: 180,
  shipment_lot_size: 100,
  customs_duty_pct: 0,
  insurance_cost_per_unit: 0.1,
};
FG100_BASELINE.routing_steps[0].labor_headcount = 1;
FG100_BASELINE.routing_steps[0].labor_overhead_pct = 0.15;
FG100_BASELINE.children[0].routing_steps[0].labor_headcount = 1;
FG100_BASELINE.children[0].routing_steps[0].labor_overhead_pct = 0.15;
FG100_BASELINE.children[0].children[0].logistics = {
  freight_mode: "SEA",
  origin_region: "Hsinchu, TW",
  freight_cost_per_shipment: 0,
  shipment_lot_size: 100,
  customs_duty_pct: 0.03,
  insurance_cost_per_unit: 0.05,
};

const FG100_PROPOSED_REV_B = structuredClone(FG100_LEGACY_PROPOSED_REV_B);
FG100_PROPOSED_REV_B.warehouse = {
  storage_type: "ESD_CONTROLLED",
  storage_days: 21,
  storage_rate_per_unit_month: 1.5,
  handling_cost_per_unit: 1.35,
  packaging_cost_per_unit: 1.15,
};
FG100_PROPOSED_REV_B.logistics = {
  freight_mode: "AIR",
  origin_region: "Shenzhen, CN",
  freight_cost_per_shipment: 780,
  shipment_lot_size: 100,
  customs_duty_pct: 0,
  insurance_cost_per_unit: 0.1,
};
FG100_PROPOSED_REV_B.routing_steps[0].labor_headcount = 1;
FG100_PROPOSED_REV_B.routing_steps[0].labor_overhead_pct = 0.15;
FG100_PROPOSED_REV_B.routing_steps[1].labor_headcount = 1;
FG100_PROPOSED_REV_B.routing_steps[1].labor_overhead_pct = 0.15;
FG100_PROPOSED_REV_B.children[0].routing_steps[0].labor_headcount = 1;
FG100_PROPOSED_REV_B.children[0].routing_steps[0].labor_overhead_pct = 0.15;
FG100_PROPOSED_REV_B.children[0].children[0].logistics = {
  freight_mode: "SEA",
  origin_region: "Hsinchu, TW",
  freight_cost_per_shipment: 0,
  shipment_lot_size: 100,
  customs_duty_pct: 0.03,
  insurance_cost_per_unit: 0.05,
};

const FG205_BASELINE = {
  part_id: "FG-205",
  part_name: "Precision Power Regulator 24V",
  revision: "Rev C",
  type: "MAKE",
  uom: "PCS",
  qty_per: 1,
  scrap_rate: 0,
  standard_lot_size: 200,
  warehouse: {
    storage_type: "STANDARD",
    storage_days: 5,
    storage_rate_per_unit_month: 0.6,
    handling_cost_per_unit: 0.35,
    packaging_cost_per_unit: 0.4,
  },
  logistics: {
    freight_mode: "TRUCK",
    origin_region: "Monterrey, MX",
    freight_cost_per_shipment: 220,
    shipment_lot_size: 200,
    customs_duty_pct: 0,
    insurance_cost_per_unit: 0,
  },
  children: [
    {
      part_id: "SA-210",
      part_name: "Toroidal Inductor Core Assembly",
      revision: "Rev C",
      type: "MAKE",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0,
      standard_lot_size: 200,
      children: [
        {
          part_id: "BP-411",
          part_name: "Enameled Copper Magnet Wire",
          revision: "Rev C",
          type: "BUY",
          uom: "KG",
          qty_per: 0.6,
          scrap_rate: 0.03,
          unit_price: 14,
          material_spec: "AWG 18 Class-H Copper",
        },
        {
          part_id: "BP-412",
          part_name: "Ferrite Toroid Core",
          revision: "Rev C",
          type: "BUY",
          uom: "PCS",
          qty_per: 1,
          scrap_rate: 0.01,
          unit_price: 4.5,
          material_spec: "MnZn High-Flux Core",
        },
      ],
      routing_steps: [
        {
          op_seq: 10,
          op_name: "Automated Coil Winding",
          work_center: "WC-WND-03",
          setup_time_min: 40,
          run_time_min: 5,
          machine_time_min: 5,
          labor_rate_per_hr: 28,
          machine_rate_per_hr: 42,
          labor_headcount: 1,
          labor_overhead_pct: 0.1,
        },
      ],
    },
    {
      part_id: "BP-415",
      part_name: "DIN-Rail Polycarbonate Enclosure",
      revision: "Rev C",
      type: "BUY",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0,
      unit_price: 6.2,
      material_spec: "UL94 V-0 Flame Retardant PC",
    },
    {
      part_id: "BP-416",
      part_name: "MOSFET Switching Stage PCB",
      revision: "Rev C",
      type: "BUY",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0.02,
      unit_price: 9.8,
    },
  ],
  routing_steps: [
    {
      op_seq: 10,
      op_name: "Enclosure Integration & Wiring",
      work_center: "WC-ASM-01",
      setup_time_min: 30,
      run_time_min: 8,
      machine_time_min: 0,
      labor_rate_per_hr: 30,
      machine_rate_per_hr: 0,
      labor_headcount: 1,
      labor_overhead_pct: 0.1,
    },
    {
      op_seq: 20,
      op_name: "Dielectric Hi-Pot Verification",
      work_center: "WC-TST-02",
      setup_time_min: 20,
      run_time_min: 3,
      machine_time_min: 3,
      labor_rate_per_hr: 32,
      machine_rate_per_hr: 24,
      labor_headcount: 1,
      labor_overhead_pct: 0.1,
    },
  ],
};

const FG205_PROPOSED = structuredClone(FG205_BASELINE);
FG205_PROPOSED.revision = "Rev D";
FG205_PROPOSED.children[0].revision = "Rev D";
FG205_PROPOSED.children[0].children[0].revision = "Rev D";
FG205_PROPOSED.children[0].children[0].unit_price = 14.75;
FG205_PROPOSED.children[0].children[0].notes =
  "Q4 LME copper quarterly contract indexation (+5.3% raw wire rate).";

const FG310_BASELINE = {
  part_id: "FG-310",
  part_name: "Brushless Servo Actuator Drive",
  revision: "Rev A",
  type: "MAKE",
  uom: "PCS",
  qty_per: 1,
  scrap_rate: 0,
  standard_lot_size: 50,
  warehouse: {
    storage_type: "HEAVY_RACK",
    storage_days: 10,
    storage_rate_per_unit_month: 1.2,
    handling_cost_per_unit: 0.8,
    packaging_cost_per_unit: 0.6,
  },
  logistics: {
    freight_mode: "TRUCK",
    origin_region: "Stuttgart, DE",
    freight_cost_per_shipment: 250,
    shipment_lot_size: 50,
    customs_duty_pct: 0.02,
    insurance_cost_per_unit: 0.15,
  },
  children: [
    {
      part_id: "SA-315",
      part_name: "Planetary Gearhead Sub-Assembly",
      revision: "Rev A",
      type: "MAKE",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0,
      standard_lot_size: 50,
      children: [
        {
          part_id: "BP-501",
          part_name: "Hardened Steel Sun Gear",
          revision: "Rev A",
          type: "BUY",
          uom: "PCS",
          qty_per: 1,
          scrap_rate: 0.01,
          unit_price: 18.5,
        },
        {
          part_id: "BP-502",
          part_name: "Synthetic Gear Lubricant",
          revision: "Rev A",
          type: "BUY",
          uom: "G",
          qty_per: 45,
          scrap_rate: 0.05,
          unit_price: 0.08,
        },
      ],
      routing_steps: [
        {
          op_seq: 10,
          op_name: "Gear Mesh Press & Greasing",
          work_center: "WC-MECH-02",
          setup_time_min: 45,
          run_time_min: 14,
          machine_time_min: 10,
          labor_rate_per_hr: 34,
          machine_rate_per_hr: 48,
          labor_headcount: 1,
          labor_overhead_pct: 0.12,
        },
      ],
    },
    {
      part_id: "BP-510",
      part_name: "Optical Encoder Module 2048 PPR",
      revision: "Rev A",
      type: "BUY",
      uom: "PCS",
      qty_per: 1,
      scrap_rate: 0.02,
      unit_price: 24,
    },
  ],
  routing_steps: [
    {
      op_seq: 10,
      op_name: "Motor Coupling & Calibration",
      work_center: "WC-ASM-04",
      setup_time_min: 30,
      run_time_min: 15,
      machine_time_min: 6,
      labor_rate_per_hr: 32,
      machine_rate_per_hr: 40,
      labor_headcount: 1,
      labor_overhead_pct: 0.12,
    },
  ],
};

const FG310_PROPOSED_FAULTY = structuredClone(FG310_BASELINE);
FG310_PROPOSED_FAULTY.revision = "Rev B";
FG310_PROPOSED_FAULTY.logistics.shipment_lot_size = 0;
FG310_PROPOSED_FAULTY.children[0].routing_steps = [];
FG310_PROPOSED_FAULTY.children[0].children[0].qty_per = -2;
FG310_PROPOSED_FAULTY.children[0].children[1].uom = "TUBE";

const FG420_BASELINE = {
  part_id: "FG-420",
  part_name: "High-Pressure Titanium Valve Manifold",
  revision: "Rev B",
  type: "MAKE",
  uom: "PCS",
  qty_per: 1,
  scrap_rate: 0,
  standard_lot_size: 40,
  material_spec: "Grade 5 Ti-6Al-4V (300 Bar Hydraulic)",
  warehouse: {
    storage_type: "HEAVY_RACK",
    storage_days: 12,
    storage_rate_per_unit_month: 1.5,
    handling_cost_per_unit: 1.1,
    packaging_cost_per_unit: 0.9,
  },
  children: [
    {
      part_id: "BP-601",
      part_name: "Ti-6Al-4V Forged Billet Block",
      revision: "Rev B",
      type: "BUY",
      uom: "KG",
      qty_per: 2.4,
      scrap_rate: 0.08,
      unit_price: 42,
      material_spec: "AMS 4928 Grade 5 Titanium Alloy",
      logistics: {
        freight_mode: "SEA",
        origin_region: "Osaka, JP",
        freight_cost_per_shipment: 140,
        shipment_lot_size: 40,
        customs_duty_pct: 0.02,
        insurance_cost_per_unit: 0.2,
      },
    },
    {
      part_id: "BP-602",
      part_name: "Viton FKM High-Pressure O-Ring Kit",
      revision: "Rev B",
      type: "BUY",
      uom: "SET",
      qty_per: 1,
      scrap_rate: 0.02,
      unit_price: 8.5,
      material_spec: "FKM Fluoroelastomer 200C Rated",
    },
  ],
  routing_steps: [
    {
      op_seq: 10,
      op_name: "5-Axis CNC Titanium Milling & Port Boring",
      work_center: "WC-CNC-5AX-01",
      setup_time_min: 90,
      run_time_min: 18,
      machine_time_min: 42,
      labor_rate_per_hr: 42,
      machine_rate_per_hr: 115,
      labor_headcount: 1,
      labor_overhead_pct: 0.18,
    },
    {
      op_seq: 20,
      op_name: "Hydrostatic 450 Bar Pressure Test",
      work_center: "WC-HYD-TST-01",
      setup_time_min: 30,
      run_time_min: 10,
      machine_time_min: 10,
      labor_rate_per_hr: 36,
      machine_rate_per_hr: 55,
      labor_headcount: 1,
      labor_overhead_pct: 0.15,
    },
  ],
};

const FG420_PROPOSED_SEMANTIC_ANOMALY = structuredClone(FG420_BASELINE);
FG420_PROPOSED_SEMANTIC_ANOMALY.revision = "Rev C";
FG420_PROPOSED_SEMANTIC_ANOMALY.routing_steps[0].machine_time_min = 0.05;
FG420_PROPOSED_SEMANTIC_ANOMALY.routing_steps[0].run_time_min = 0.05;
FG420_PROPOSED_SEMANTIC_ANOMALY.routing_steps[0].notes =
  "Updated CAM cycle time export from new post-processor.";
FG420_PROPOSED_SEMANTIC_ANOMALY.children[0].material_spec =
  "PLA Biodegradable Thermoplastic Filament (60C Max)";
FG420_PROPOSED_SEMANTIC_ANOMALY.children[0].logistics = {
  freight_mode: "EXPRESS",
  origin_region: "Osaka, JP",
  freight_cost_per_shipment: 960,
  shipment_lot_size: 40,
  customs_duty_pct: 0.02,
  insurance_cost_per_unit: 0.2,
};

const INDUSTRIAL_SCENARIOS = [
  {
    scenario_id: "scenario-1-clean-pass",
    short_label: "Scenario 1 \xB7 Clean Revision",
    title: "FG-205 Precision Power Regulator (Rev C -> Rev D)",
    summary:
      "Routine quarterly copper wire indexation (+$0.46 / +1.03%) with TRUCK freight ($220 / 200 pcs) and STANDARD 5-day warehouse profile. Clean pass.",
    expected_outcome: "CLEAN_PASS",
    submitted_by: "Marcus Tan",
    department: "Purchasing & Cost Engineering",
    change_notes:
      "Applied Q4 LME copper wire supplier index update on BP-411 ($14.00 -> $14.75/kg). Retained TRUCK freight and STANDARD 5d warehouse handling.",
    baseline: FG205_BASELINE,
    proposed: FG205_PROPOSED,
  },
  {
    scenario_id: "scenario-2a-hard-block",
    short_label: "Scenario 2A \xB7 Hard Rule Block",
    title: "FG-310 Servo Actuator Drive (Rev A -> Rev B)",
    summary:
      'Contains hard schema & logistics errors (negative qty_per, invalid UOM "TUBE", missing sub-assembly routing, shipment_lot_size 0). Blocked by R2, R3, R4, R7.',
    expected_outcome: "BLOCKED_HARD_RULE",
    submitted_by: "Nadia Lim",
    department: "Production Engineering",
    change_notes:
      "Draft ECO migrating gearhead lubrication spec, updating sun gear BOM quantities, and modifying shipment lot sizing.",
    baseline: FG310_BASELINE,
    proposed: FG310_PROPOSED_FAULTY,
  },
  {
    scenario_id: "scenario-2b-ai-semantic-block",
    short_label: "Scenario 2B \xB7 AI Semantic Block",
    title: "FG-420 Titanium Valve Manifold (Rev B -> Rev C)",
    summary:
      "Passes R1\u2013R7 checks, then caught by AI Semantic Guard: 0.05 min CNC cycle time, PLA filament spec mismatch, and $960 EXPRESS air freight on 2.4 kg titanium billet.",
    expected_outcome: "BLOCKED_AI_SEMANTIC",
    submitted_by: "Farid Rahman",
    department: "Manufacturing Engineering",
    change_notes:
      "Imported updated CNC post-processor timings, revised billet spec, and switched BP-601 inbound freight from SEA to EXPRESS.",
    baseline: FG420_BASELINE,
    proposed: FG420_PROPOSED_SEMANTIC_ANOMALY,
  },
  {
    scenario_id: "scenario-3-variance-spike",
    short_label: "Scenario 3 \xB7 6-Pillar Variance Spike",
    title: "FG-100 Industrial Sensor Module (Rev A -> Rev B)",
    summary:
      "6-pillar cost spike: $45.32 -> $64.68 (+$19.35 / +42.70%) driven by MCU price (+$5.10), Burn-In QC Op 20 (+$6.45), ESD warehouse dwell (+$1.65), and SEA->AIR freight (+$6.15).",
    expected_outcome: "VARIANCE_SPIKE",
    submitted_by: "Chiew Hao Yi",
    department: "Production & Quality Engineering",
    change_notes:
      "ECO-2026-418: Migrated BP-301 MCU to AEC-Q100 ($10 -> $15, 3% duty), added Burn-In QC Op 20, extended ESD warehouse dwell (7d -> 21d), and expedited FG-100 freight SEA -> AIR.",
    baseline: FG100_BASELINE,
    proposed: FG100_PROPOSED_REV_B,
  },
];

const GOLDEN_SCENARIOS = EVERYDAY_SCENARIOS;

function generateRandomMutation(preferredType) {
  const types = [
    "PRICE_SURGE",
    "SCRAP_AND_ROUTING_DRIFT",
    "MISSING_ROUTING_ERROR",
    "CIRCULAR_BOM_ERROR",
    "SEMANTIC_CYCLE_ANOMALY",
    "FREIGHT_MODE_SURGE",
    "WAREHOUSE_DWELL_SPIKE",
  ];
  const chosen =
    preferredType ?? types[Math.floor(Math.random() * types.length)];
  const baseline = structuredClone(FG100_BASELINE);
  const proposed = structuredClone(FG100_BASELINE);
  const revTag = `Rev M${Math.floor(10 + Math.random() * 89)}`;
  proposed.revision = revTag;

  switch (chosen) {
    case "PRICE_SURGE": {
      const surgePct = 35 + Math.floor(Math.random() * 35);
      const housing = proposed.children[1];
      const newPrice = Math.round(12 * (1 + surgePct / 100) * 100) / 100;
      housing.unit_price = newPrice;
      housing.revision = revTag;
      housing.notes = `Spot-buy aluminum extrusion surcharge (+${surgePct}%).`;
      const desc = `Injected +${surgePct}% supplier price surge on BP-303 Aluminum Housing ($12.00 -> $${newPrice.toFixed(2)}).`;
      return {
        mutation_type: chosen,
        mutation_description: desc,
        scenario: {
          scenario_id: `mutated-${Date.now()}`,
          short_label: "Live Mutation \xB7 Price Surge",
          title: `FG-100 Industrial Sensor Module (Rev A -> ${revTag})`,
          summary: desc,
          expected_outcome: "VARIANCE_SPIKE",
          submitted_by: "Live Stress Test",
          department: "Q&A Dynamic Simulation",
          change_notes: desc,
          baseline,
          proposed,
        },
      };
    }
    case "SCRAP_AND_ROUTING_DRIFT": {
      const mcu = proposed.children[0].children[0];
      const newScrap = Math.round((0.12 + Math.random() * 0.1) * 100) / 100;
      mcu.scrap_rate = newScrap;
      const runIncrease = 4 + Math.floor(Math.random() * 8);
      proposed.routing_steps[0].run_time_min += runIncrease;
      const desc = `Injected BP-301 scrap rate spike (2% -> ${(newScrap * 100).toFixed(0)}%) and +${runIncrease} min final assembly run-time drift on Op 10.`;
      return {
        mutation_type: chosen,
        mutation_description: desc,
        scenario: {
          scenario_id: `mutated-${Date.now()}`,
          short_label: "Live Mutation \xB7 Scrap & Routing",
          title: `FG-100 Industrial Sensor Module (Rev A -> ${revTag})`,
          summary: desc,
          expected_outcome: "VARIANCE_SPIKE",
          submitted_by: "Live Stress Test",
          department: "Q&A Dynamic Simulation",
          change_notes: desc,
          baseline,
          proposed,
        },
      };
    }
    case "MISSING_ROUTING_ERROR": {
      proposed.children[0].routing_steps = [];
      proposed.children[0].children[1].uom = "PKT";
      const desc =
        "Injected R4 error (stripped all routing steps from SA-200) and R3 error (invalid UOM 'PKT' on BP-302).";
      return {
        mutation_type: chosen,
        mutation_description: desc,
        scenario: {
          scenario_id: `mutated-${Date.now()}`,
          short_label: "Live Mutation \xB7 Hard Guard",
          title: `FG-100 Industrial Sensor Module (Rev A -> ${revTag})`,
          summary: desc,
          expected_outcome: "BLOCKED_HARD_RULE",
          submitted_by: "Live Stress Test",
          department: "Q&A Dynamic Simulation",
          change_notes: desc,
          baseline,
          proposed,
        },
      };
    }
    case "CIRCULAR_BOM_ERROR": {
      proposed.children[0].children.push({
        part_id: "FG-100",
        part_name: "Industrial Sensor Module (Cyclic Ref)",
        revision: revTag,
        type: "MAKE",
        uom: "PCS",
        qty_per: 1,
        scrap_rate: 0,
        standard_lot_size: 100,
        children: [],
        routing_steps: [],
      });
      const desc =
        "Injected R5 circular BOM back-edge (FG-100 -> SA-200 -> FG-100) to verify DFS cycle prevention.";
      return {
        mutation_type: chosen,
        mutation_description: desc,
        scenario: {
          scenario_id: `mutated-${Date.now()}`,
          short_label: "Live Mutation \xB7 Cycle Detection",
          title: `FG-100 Industrial Sensor Module (Rev A -> ${revTag})`,
          summary: desc,
          expected_outcome: "BLOCKED_HARD_RULE",
          submitted_by: "Live Stress Test",
          department: "Q&A Dynamic Simulation",
          change_notes: desc,
          baseline,
          proposed,
        },
      };
    }
    case "SEMANTIC_CYCLE_ANOMALY": {
      proposed.children[0].routing_steps[0].run_time_min = 0.03;
      proposed.children[0].routing_steps[0].machine_time_min = 0.03;
      proposed.children[1].material_spec = "Untreated Cardboard Packaging Board";
      const desc =
        "Injected subtle semantic anomalies: SMT Placement cycle time reduced to 0.03 min (1.8s) and IP67 Aluminum Housing spec altered to Untreated Cardboard.";
      return {
        mutation_type: chosen,
        mutation_description: desc,
        scenario: {
          scenario_id: `mutated-${Date.now()}`,
          short_label: "Live Mutation \xB7 AI Semantic",
          title: `FG-100 Industrial Sensor Module (Rev A -> ${revTag})`,
          summary: desc,
          expected_outcome: "BLOCKED_AI_SEMANTIC",
          submitted_by: "Live Stress Test",
          department: "Q&A Dynamic Simulation",
          change_notes: desc,
          baseline,
          proposed,
        },
      };
    }
    case "FREIGHT_MODE_SURGE": {
      const expressCost = 920 + Math.floor(Math.random() * 480);
      proposed.logistics = {
        ...proposed.logistics,
        freight_mode: "EXPRESS",
        freight_cost_per_shipment: expressCost,
        shipment_lot_size: 80,
      };
      const desc = `Switched FG-100 logistics from SEA ($180 / lot 100) to EXPRESS ($${expressCost} / lot 80), spiking inbound unit freight.`;
      return {
        mutation_type: chosen,
        mutation_description: desc,
        scenario: {
          scenario_id: `mutated-${Date.now()}`,
          short_label: "Live Mutation \xB7 Freight Surge",
          title: `FG-100 Industrial Sensor Module (Rev A -> ${revTag})`,
          summary: desc,
          expected_outcome: "VARIANCE_SPIKE",
          submitted_by: "Live Stress Test",
          department: "Q&A Dynamic Simulation",
          change_notes: desc,
          baseline,
          proposed,
        },
      };
    }
    case "WAREHOUSE_DWELL_SPIKE":
    default: {
      const dwellDays = 50 + Math.floor(Math.random() * 35);
      proposed.warehouse = {
        ...proposed.warehouse,
        storage_days: dwellDays,
        handling_cost_per_unit: 1.65,
        packaging_cost_per_unit: 1.25,
      };
      const desc = `Injected ESD warehouse dwell spike on FG-100 (7d -> ${dwellDays}d) with elevated handling ($0.90 -> $1.65) and packaging ($0.65 -> $1.25).`;
      return {
        mutation_type: "WAREHOUSE_DWELL_SPIKE",
        mutation_description: desc,
        scenario: {
          scenario_id: `mutated-${Date.now()}`,
          short_label: "Live Mutation \xB7 Warehouse Dwell",
          title: `FG-100 Industrial Sensor Module (Rev A -> ${revTag})`,
          summary: desc,
          expected_outcome: "VARIANCE_SPIKE",
          submitted_by: "Live Stress Test",
          department: "Q&A Dynamic Simulation",
          change_notes: desc,
          baseline,
          proposed,
        },
      };
    }
  }
}

export {
  FG100_BASELINE,
  FG100_LEGACY_BASELINE,
  FG100_LEGACY_PROPOSED_REV_B,
  FG100_PROPOSED_REV_B,
  GOLDEN_SCENARIOS,
  INDUSTRIAL_SCENARIOS,
  generateRandomMutation,
};

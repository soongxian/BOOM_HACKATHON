function round6(value) {
  const rounded = Math.round((value + Number.EPSILON) * 1e6) / 1e6;
  return rounded === 0 ? 0 : rounded;
}

function round2(value) {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function computeNodeWarehouse(node, parentId, level, cumulativeEffQty, warehouseLines) {
  if (!node.warehouse) return 0;
  const wh = node.warehouse;
  const storageDays = wh.storage_days ?? 0;
  const storageRate = wh.storage_rate_per_unit_month ?? 0;
  const handling = wh.handling_cost_per_unit ?? 0;
  const packaging = wh.packaging_cost_per_unit ?? 0;
  const unitWh = round6(handling + packaging + (storageDays / 30) * storageRate);
  const extendedWh = round6(cumulativeEffQty * unitWh);

  warehouseLines.push({
    key: `${parentId}::${node.part_id}::WH`,
    part_id: node.part_id,
    part_name: node.part_name,
    parent_id: parentId,
    level,
    storage_type: wh.storage_type || "STANDARD",
    storage_days: storageDays,
    storage_rate_per_unit_month: storageRate,
    handling_cost_per_unit: handling,
    packaging_cost_per_unit: packaging,
    cumulative_eff_qty: cumulativeEffQty,
    unit_cost: unitWh,
    extended_cost: extendedWh,
  });

  return unitWh;
}

function computeNodeLogistics(
  node,
  parentId,
  level,
  cumulativeEffQty,
  rootLotSize,
  logisticsLines,
) {
  if (!node.logistics) return 0;
  const log = node.logistics;
  const shipLot = Math.max(
    1,
    Number(log.shipment_lot_size ?? node.standard_lot_size ?? rootLotSize ?? 1),
  );
  const freightPerShipment = log.freight_cost_per_shipment ?? 0;
  const customsDutyPct = log.customs_duty_pct ?? 0;
  const insurancePerUnit = log.insurance_cost_per_unit ?? 0;
  const dutyBase = node.type === "BUY" ? (node.unit_price ?? 0) : 0;
  const unitLog = round6(
    freightPerShipment / shipLot + dutyBase * customsDutyPct + insurancePerUnit,
  );
  const extendedLog = round6(cumulativeEffQty * unitLog);

  logisticsLines.push({
    key: `${parentId}::${node.part_id}::LOG`,
    part_id: node.part_id,
    part_name: node.part_name,
    parent_id: parentId,
    level,
    freight_mode: log.freight_mode || "SEA",
    origin_region: log.origin_region || "",
    freight_cost_per_shipment: freightPerShipment,
    shipment_lot_size: shipLot,
    customs_duty_pct: customsDutyPct,
    insurance_cost_per_unit: insurancePerUnit,
    cumulative_eff_qty: cumulativeEffQty,
    unit_cost: unitLog,
    extended_cost: extendedLog,
  });

  return unitLog;
}

function computeCostRollup(root) {
  const materialLines = [];
  const routingLines = [];
  const warehouseLines = [];
  const logisticsLines = [];
  const rootLotSize = Math.max(1, Number(root?.standard_lot_size ?? 1));

  function rollupNode(node, parentId, level, parentCumulativeEffQty) {
    const qtyPer = level === 0 ? 1 : (node.qty_per ?? 0);
    const scrapRate = level === 0 ? 0 : (node.scrap_rate ?? 0);
    const effectiveQty = round6(qtyPer * (1 + scrapRate));
    const cumulativeEffQty = round6(parentCumulativeEffQty * effectiveQty);

    const unitWh = computeNodeWarehouse(
      node,
      parentId,
      level,
      cumulativeEffQty,
      warehouseLines,
    );
    const unitLog = computeNodeLogistics(
      node,
      parentId,
      level,
      cumulativeEffQty,
      rootLotSize,
      logisticsLines,
    );

    if (node.type === "BUY") {
      const unitPrice = round6(node.unit_price ?? 0);
      const extendedMatCost = round6(cumulativeEffQty * unitPrice);
      const unitStandardCost = round6(unitPrice + unitWh + unitLog);
      const extendedCost = round6(cumulativeEffQty * unitStandardCost);

      materialLines.push({
        key: `${parentId}::${node.part_id}`,
        part_id: node.part_id,
        part_name: node.part_name,
        revision: node.revision,
        parent_id: parentId,
        level,
        uom: node.uom,
        qty_per: node.qty_per,
        scrap_rate: node.scrap_rate,
        cumulative_eff_qty: cumulativeEffQty,
        unit_price: unitPrice,
        extended_cost: extendedMatCost,
      });

      return {
        part_id: node.part_id,
        part_name: node.part_name,
        revision: node.revision,
        type: "BUY",
        level,
        qty_per: node.qty_per,
        scrap_rate: node.scrap_rate,
        effective_qty: effectiveQty,
        child_material_rollup: 0,
        direct_labor_cost: 0,
        machine_cost: 0,
        warehouse_cost: unitWh,
        logistics_cost: unitLog,
        total_routing_cost: 0,
        unit_standard_cost: unitStandardCost,
        extended_cost: extendedCost,
        children: [],
      };
    }

    const lotSize = Math.max(1, Number(node.standard_lot_size ?? 1));
    const childrenNodes = (node.children ?? []).map((child) =>
      rollupNode(child, node.part_id, level + 1, cumulativeEffQty),
    );

    let childMaterialRollup = 0;
    for (const childResult of childrenNodes) {
      childMaterialRollup = round6(
        childMaterialRollup +
          childResult.effective_qty * childResult.unit_standard_cost,
      );
    }

    let totalLaborCostPerUnit = 0;
    let totalMachineCostPerUnit = 0;
    let totalRoutingCostPerUnit = 0;

    for (const step of node.routing_steps ?? []) {
      const headcount = Number(step.labor_headcount ?? 1);
      const laborOverheadPct = Number(step.labor_overhead_pct ?? 0);
      const setupLabor =
        ((step.setup_time_min ?? 0) / 60) *
        (step.labor_rate_per_hr ?? 0) /
        lotSize *
        headcount *
        (1 + laborOverheadPct);
      const runLabor =
        ((step.run_time_min ?? 0) / 60) *
        (step.labor_rate_per_hr ?? 0) *
        headcount *
        (1 + laborOverheadPct);

      const setupCostPerUnit = round6(setupLabor);
      const runLaborCostPerUnit = round6(runLabor);
      const laborCostPerUnit = round6(setupLabor + runLabor);
      const machineCostPerUnit = round6(
        ((step.machine_time_min ?? 0) / 60) * (step.machine_rate_per_hr ?? 0),
      );
      const stepCostPerUnit = round6(laborCostPerUnit + machineCostPerUnit);
      const extendedLaborCost = round6(cumulativeEffQty * laborCostPerUnit);
      const extendedMachineCost = round6(cumulativeEffQty * machineCostPerUnit);
      const extendedStepCost = round6(cumulativeEffQty * stepCostPerUnit);

      totalLaborCostPerUnit = round6(totalLaborCostPerUnit + laborCostPerUnit);
      totalMachineCostPerUnit = round6(
        totalMachineCostPerUnit + machineCostPerUnit,
      );
      totalRoutingCostPerUnit = round6(
        totalRoutingCostPerUnit + stepCostPerUnit,
      );

      routingLines.push({
        key: `${node.part_id}::OP${step.op_seq}`,
        assembly_id: node.part_id,
        assembly_name: node.part_name,
        level,
        op_seq: step.op_seq,
        op_name: step.op_name,
        work_center: step.work_center,
        standard_lot_size: lotSize,
        assembly_eff_qty: cumulativeEffQty,
        setup_time_min: step.setup_time_min,
        run_time_min: step.run_time_min,
        machine_time_min: step.machine_time_min,
        labor_rate_per_hr: step.labor_rate_per_hr,
        machine_rate_per_hr: step.machine_rate_per_hr,
        labor_headcount: headcount,
        labor_overhead_pct: laborOverheadPct,
        setup_cost_per_unit: setupCostPerUnit,
        run_labor_cost_per_unit: runLaborCostPerUnit,
        labor_cost_per_unit: laborCostPerUnit,
        machine_cost_per_unit: machineCostPerUnit,
        step_cost_per_unit: stepCostPerUnit,
        extended_labor_cost: extendedLaborCost,
        extended_machine_cost: extendedMachineCost,
        extended_step_cost: extendedStepCost,
      });
    }

    const unitStandardCost = round6(
      childMaterialRollup + totalRoutingCostPerUnit + unitWh + unitLog,
    );
    const extendedCost = round6(cumulativeEffQty * unitStandardCost);

    return {
      part_id: node.part_id,
      part_name: node.part_name,
      revision: node.revision,
      type: "MAKE",
      level,
      qty_per: qtyPer,
      scrap_rate: scrapRate,
      effective_qty: effectiveQty,
      child_material_rollup: childMaterialRollup,
      direct_labor_cost: totalLaborCostPerUnit,
      machine_cost: totalMachineCostPerUnit,
      warehouse_cost: unitWh,
      logistics_cost: unitLog,
      total_routing_cost: totalRoutingCostPerUnit,
      unit_standard_cost: unitStandardCost,
      extended_cost: extendedCost,
      children: childrenNodes,
    };
  }

  const tree = rollupNode(root, "ROOT", 0, 1);

  const totalMaterialCost = round6(
    materialLines.reduce((acc, item) => round6(acc + item.extended_cost), 0),
  );
  const totalLaborCost = round6(
    routingLines.reduce(
      (acc, item) => round6(acc + (item.extended_labor_cost ?? 0)),
      0,
    ),
  );
  const totalMachineCost = round6(
    routingLines.reduce(
      (acc, item) => round6(acc + (item.extended_machine_cost ?? 0)),
      0,
    ),
  );
  const totalWarehouseCost = round6(
    warehouseLines.reduce((acc, item) => round6(acc + item.extended_cost), 0),
  );
  const totalLogisticsCost = round6(
    logisticsLines.reduce((acc, item) => round6(acc + item.extended_cost), 0),
  );

  return {
    fg_part_id: root.part_id,
    fg_name: root.part_name,
    revision: root.revision,
    unit_standard_cost: round2(tree.unit_standard_cost),
    total_material_cost: round2(totalMaterialCost),
    total_labor_cost: round2(totalLaborCost),
    total_machine_cost: round2(totalMachineCost),
    total_routing_cost: round2(totalLaborCost + totalMachineCost),
    total_warehouse_cost: round2(totalWarehouseCost),
    total_logistics_cost: round2(totalLogisticsCost),
    tree,
    material_lines: materialLines,
    routing_lines: routingLines,
    warehouse_lines: warehouseLines,
    logistics_lines: logisticsLines,
  };
}

function getStepLaborExtended(step) {
  if (typeof step.extended_labor_cost === "number") {
    return step.extended_labor_cost;
  }
  const qty = step.assembly_eff_qty ?? 1;
  const perUnit =
    step.labor_cost_per_unit ??
    (step.setup_cost_per_unit ?? 0) + (step.run_labor_cost_per_unit ?? 0);
  return round6(qty * perUnit);
}

function getStepMachineExtended(step) {
  if (typeof step.extended_machine_cost === "number") {
    return step.extended_machine_cost;
  }
  const qty = step.assembly_eff_qty ?? 1;
  return round6(qty * (step.machine_cost_per_unit ?? 0));
}

function computeVarianceDecomposition(baseline, proposed) {
  const oldMatMap = new Map();
  for (const m of baseline.material_lines ?? []) oldMatMap.set(m.key, m);
  const newMatMap = new Map();
  for (const m of proposed.material_lines ?? []) newMatMap.set(m.key, m);
  const allMatKeys = Array.from(new Set([...oldMatMap.keys(), ...newMatMap.keys()]));

  const materialDiffs = [];
  let priceVarTotal = 0;
  let usageVarTotal = 0;
  let structuralVarTotal = 0;

  for (const key of allMatKeys) {
    const oldLine = oldMatMap.get(key);
    const newLine = newMatMap.get(key);
    if (oldLine && newLine) {
      const priceVariance = round6(
        (newLine.unit_price - oldLine.unit_price) * newLine.cumulative_eff_qty,
      );
      const usageScrapVariance = round6(
        (newLine.cumulative_eff_qty - oldLine.cumulative_eff_qty) *
          oldLine.unit_price,
      );
      const totalDelta = round6(newLine.extended_cost - oldLine.extended_cost);
      const isModified =
        Math.abs(totalDelta) > 1e-6 || oldLine.revision !== newLine.revision;
      priceVarTotal = round6(priceVarTotal + priceVariance);
      usageVarTotal = round6(usageVarTotal + usageScrapVariance);
      materialDiffs.push({
        key,
        part_id: newLine.part_id,
        part_name: newLine.part_name,
        parent_id: newLine.parent_id,
        level: newLine.level,
        old_revision: oldLine.revision,
        new_revision: newLine.revision,
        old_eff_qty: oldLine.cumulative_eff_qty,
        new_eff_qty: newLine.cumulative_eff_qty,
        old_price: oldLine.unit_price,
        new_price: newLine.unit_price,
        old_cost: round2(oldLine.extended_cost),
        new_cost: round2(newLine.extended_cost),
        price_variance: round2(priceVariance),
        usage_scrap_variance: round2(usageScrapVariance),
        structural_variance: 0,
        total_delta: round2(totalDelta),
        status: isModified ? "MODIFIED" : "UNCHANGED",
      });
    } else if (!oldLine && newLine) {
      const structuralVariance = round6(newLine.extended_cost);
      structuralVarTotal = round6(structuralVarTotal + structuralVariance);
      materialDiffs.push({
        key,
        part_id: newLine.part_id,
        part_name: newLine.part_name,
        parent_id: newLine.parent_id,
        level: newLine.level,
        new_revision: newLine.revision,
        old_eff_qty: 0,
        new_eff_qty: newLine.cumulative_eff_qty,
        old_price: 0,
        new_price: newLine.unit_price,
        old_cost: 0,
        new_cost: round2(newLine.extended_cost),
        price_variance: 0,
        usage_scrap_variance: 0,
        structural_variance: round2(structuralVariance),
        total_delta: round2(structuralVariance),
        status: "ADDED",
      });
    } else if (oldLine && !newLine) {
      const structuralVariance = round6(-oldLine.extended_cost);
      structuralVarTotal = round6(structuralVarTotal + structuralVariance);
      materialDiffs.push({
        key,
        part_id: oldLine.part_id,
        part_name: oldLine.part_name,
        parent_id: oldLine.parent_id,
        level: oldLine.level,
        old_revision: oldLine.revision,
        old_eff_qty: oldLine.cumulative_eff_qty,
        new_eff_qty: 0,
        old_price: oldLine.unit_price,
        new_price: 0,
        old_cost: round2(oldLine.extended_cost),
        new_cost: 0,
        price_variance: 0,
        usage_scrap_variance: 0,
        structural_variance: round2(structuralVariance),
        total_delta: round2(structuralVariance),
        status: "REMOVED",
      });
    }
  }

  const oldRouteMap = new Map();
  for (const r of baseline.routing_lines ?? []) oldRouteMap.set(r.key, r);
  const newRouteMap = new Map();
  for (const r of proposed.routing_lines ?? []) newRouteMap.set(r.key, r);
  const allRouteKeys = Array.from(
    new Set([...oldRouteMap.keys(), ...newRouteMap.keys()]),
  );

  const routingDiffs = [];
  let laborVarTotal = 0;
  let machineVarTotal = 0;

  for (const key of allRouteKeys) {
    const oldStep = oldRouteMap.get(key);
    const newStep = newRouteMap.get(key);
    if (oldStep && newStep) {
      const oldLaborCost = getStepLaborExtended(oldStep);
      const newLaborCost = getStepLaborExtended(newStep);
      const laborVariance = round6(newLaborCost - oldLaborCost);

      const oldMachineCost = getStepMachineExtended(oldStep);
      const newMachineCost = getStepMachineExtended(newStep);
      const machineVariance = round6(newMachineCost - oldMachineCost);

      const routingVariance = round6(laborVariance + machineVariance);
      laborVarTotal = round6(laborVarTotal + laborVariance);
      machineVarTotal = round6(machineVarTotal + machineVariance);

      const isModified = Math.abs(routingVariance) > 1e-6;
      routingDiffs.push({
        key,
        assembly_id: newStep.assembly_id,
        assembly_name: newStep.assembly_name,
        level: newStep.level,
        op_seq: newStep.op_seq,
        op_name: newStep.op_name,
        old_setup_min: oldStep.setup_time_min,
        new_setup_min: newStep.setup_time_min,
        old_run_min: oldStep.run_time_min,
        new_run_min: newStep.run_time_min,
        old_machine_min: oldStep.machine_time_min,
        new_machine_min: newStep.machine_time_min,
        old_labor_cost: round2(oldLaborCost),
        new_labor_cost: round2(newLaborCost),
        labor_variance: round2(laborVariance),
        old_machine_cost: round2(oldMachineCost),
        new_machine_cost: round2(newMachineCost),
        machine_variance: round2(machineVariance),
        old_cost: round2(oldStep.extended_step_cost),
        new_cost: round2(newStep.extended_step_cost),
        routing_rate_time_variance: round2(routingVariance),
        structural_variance: 0,
        total_delta: round2(routingVariance),
        status: isModified ? "MODIFIED" : "UNCHANGED",
      });
    } else if (!oldStep && newStep) {
      const newLaborCost = getStepLaborExtended(newStep);
      const newMachineCost = getStepMachineExtended(newStep);
      const structuralVariance = round6(newStep.extended_step_cost);
      structuralVarTotal = round6(structuralVarTotal + structuralVariance);
      routingDiffs.push({
        key,
        assembly_id: newStep.assembly_id,
        assembly_name: newStep.assembly_name,
        level: newStep.level,
        op_seq: newStep.op_seq,
        op_name: newStep.op_name,
        old_setup_min: 0,
        new_setup_min: newStep.setup_time_min,
        old_run_min: 0,
        new_run_min: newStep.run_time_min,
        old_machine_min: 0,
        new_machine_min: newStep.machine_time_min,
        old_labor_cost: 0,
        new_labor_cost: round2(newLaborCost),
        labor_variance: 0,
        old_machine_cost: 0,
        new_machine_cost: round2(newMachineCost),
        machine_variance: 0,
        old_cost: 0,
        new_cost: round2(newStep.extended_step_cost),
        routing_rate_time_variance: 0,
        structural_variance: round2(structuralVariance),
        total_delta: round2(structuralVariance),
        status: "ADDED",
      });
    } else if (oldStep && !newStep) {
      const oldLaborCost = getStepLaborExtended(oldStep);
      const oldMachineCost = getStepMachineExtended(oldStep);
      const structuralVariance = round6(-oldStep.extended_step_cost);
      structuralVarTotal = round6(structuralVarTotal + structuralVariance);
      routingDiffs.push({
        key,
        assembly_id: oldStep.assembly_id,
        assembly_name: oldStep.assembly_name,
        level: oldStep.level,
        op_seq: oldStep.op_seq,
        op_name: oldStep.op_name,
        old_setup_min: oldStep.setup_time_min,
        new_setup_min: 0,
        old_run_min: oldStep.run_time_min,
        new_run_min: 0,
        old_machine_min: oldStep.machine_time_min,
        new_machine_min: 0,
        old_labor_cost: round2(oldLaborCost),
        new_labor_cost: 0,
        labor_variance: 0,
        old_machine_cost: round2(oldMachineCost),
        new_machine_cost: 0,
        machine_variance: 0,
        old_cost: round2(oldStep.extended_step_cost),
        new_cost: 0,
        routing_rate_time_variance: 0,
        structural_variance: round2(structuralVariance),
        total_delta: round2(structuralVariance),
        status: "REMOVED",
      });
    }
  }

  const oldWhMap = new Map();
  for (const w of baseline.warehouse_lines ?? []) oldWhMap.set(w.key, w);
  const newWhMap = new Map();
  for (const w of proposed.warehouse_lines ?? []) newWhMap.set(w.key, w);
  const allWhKeys = Array.from(new Set([...oldWhMap.keys(), ...newWhMap.keys()]));

  const warehouseDiffs = [];
  let warehouseVarTotal = 0;

  for (const key of allWhKeys) {
    const oldWh = oldWhMap.get(key);
    const newWh = newWhMap.get(key);
    const oldCostRaw = oldWh ? oldWh.extended_cost : 0;
    const newCostRaw = newWh ? newWh.extended_cost : 0;
    const deltaRaw = round6(newCostRaw - oldCostRaw);
    warehouseVarTotal = round6(warehouseVarTotal + deltaRaw);

    const status = !oldWh
      ? "ADDED"
      : !newWh
        ? "REMOVED"
        : Math.abs(deltaRaw) > 1e-6
          ? "MODIFIED"
          : "UNCHANGED";
    const ref = newWh || oldWh;
    warehouseDiffs.push({
      key,
      part_id: ref.part_id,
      part_name: ref.part_name,
      parent_id: ref.parent_id,
      level: ref.level,
      old_storage_type: oldWh?.storage_type ?? null,
      new_storage_type: newWh?.storage_type ?? null,
      old_storage_days: oldWh?.storage_days ?? 0,
      new_storage_days: newWh?.storage_days ?? 0,
      old_eff_qty: oldWh?.cumulative_eff_qty ?? 0,
      new_eff_qty: newWh?.cumulative_eff_qty ?? 0,
      old_unit_cost: oldWh?.unit_cost ?? 0,
      new_unit_cost: newWh?.unit_cost ?? 0,
      old_cost: round2(oldCostRaw),
      new_cost: round2(newCostRaw),
      warehouse_variance: round2(deltaRaw),
      total_delta: round2(deltaRaw),
      status,
    });
  }

  const oldLogMap = new Map();
  for (const l of baseline.logistics_lines ?? []) oldLogMap.set(l.key, l);
  const newLogMap = new Map();
  for (const l of proposed.logistics_lines ?? []) newLogMap.set(l.key, l);
  const allLogKeys = Array.from(new Set([...oldLogMap.keys(), ...newLogMap.keys()]));

  const logisticsDiffs = [];
  let logisticsVarTotal = 0;

  for (const key of allLogKeys) {
    const oldLog = oldLogMap.get(key);
    const newLog = newLogMap.get(key);
    const oldCostRaw = oldLog ? oldLog.extended_cost : 0;
    const newCostRaw = newLog ? newLog.extended_cost : 0;
    const deltaRaw = round6(newCostRaw - oldCostRaw);
    logisticsVarTotal = round6(logisticsVarTotal + deltaRaw);

    const status = !oldLog
      ? "ADDED"
      : !newLog
        ? "REMOVED"
        : Math.abs(deltaRaw) > 1e-6
          ? "MODIFIED"
          : "UNCHANGED";
    const ref = newLog || oldLog;
    logisticsDiffs.push({
      key,
      part_id: ref.part_id,
      part_name: ref.part_name,
      parent_id: ref.parent_id,
      level: ref.level,
      old_freight_mode: oldLog?.freight_mode ?? null,
      new_freight_mode: newLog?.freight_mode ?? null,
      origin_region: newLog?.origin_region ?? oldLog?.origin_region ?? "",
      old_shipment_lot_size: oldLog?.shipment_lot_size ?? 0,
      new_shipment_lot_size: newLog?.shipment_lot_size ?? 0,
      old_freight_cost_per_shipment: oldLog?.freight_cost_per_shipment ?? 0,
      new_freight_cost_per_shipment: newLog?.freight_cost_per_shipment ?? 0,
      old_customs_duty_pct: oldLog?.customs_duty_pct ?? 0,
      new_customs_duty_pct: newLog?.customs_duty_pct ?? 0,
      old_eff_qty: oldLog?.cumulative_eff_qty ?? 0,
      new_eff_qty: newLog?.cumulative_eff_qty ?? 0,
      old_unit_cost: oldLog?.unit_cost ?? 0,
      new_unit_cost: newLog?.unit_cost ?? 0,
      old_cost: round2(oldCostRaw),
      new_cost: round2(newCostRaw),
      logistics_variance: round2(deltaRaw),
      total_delta: round2(deltaRaw),
      status,
    });
  }

  const oldStdRaw = baseline.tree.unit_standard_cost;
  const newStdRaw = proposed.tree.unit_standard_cost;
  const totalDeltaRaw = round6(newStdRaw - oldStdRaw);
  const totalDeltaPct =
    oldStdRaw > 0 ? round2((totalDeltaRaw / oldStdRaw) * 100) : 0;

  const routingVarTotal = round6(laborVarTotal + machineVarTotal);
  const reconciliationSumRaw = round6(
    priceVarTotal +
      usageVarTotal +
      laborVarTotal +
      machineVarTotal +
      warehouseVarTotal +
      logisticsVarTotal +
      structuralVarTotal,
  );
  const reconciliationResidualRaw = round6(totalDeltaRaw - reconciliationSumRaw);

  return {
    old_standard_cost: round2(oldStdRaw),
    new_standard_cost: round2(newStdRaw),
    total_cost_delta: round2(totalDeltaRaw),
    total_cost_delta_pct: totalDeltaPct,
    price_variance_total: round2(priceVarTotal),
    usage_scrap_variance_total: round2(usageVarTotal),
    labor_variance_total: round2(laborVarTotal),
    machine_variance_total: round2(machineVarTotal),
    routing_rate_time_variance_total: round2(routingVarTotal),
    warehouse_variance_total: round2(warehouseVarTotal),
    logistics_variance_total: round2(logisticsVarTotal),
    structural_variance_total: round2(structuralVarTotal),
    reconciliation_sum: round2(reconciliationSumRaw),
    reconciliation_residual: round2(reconciliationResidualRaw),
    old_material_cost: baseline.total_material_cost ?? 0,
    new_material_cost: proposed.total_material_cost ?? 0,
    old_labor_cost: baseline.total_labor_cost ?? 0,
    new_labor_cost: proposed.total_labor_cost ?? 0,
    old_machine_cost: baseline.total_machine_cost ?? 0,
    new_machine_cost: proposed.total_machine_cost ?? 0,
    old_warehouse_cost: baseline.total_warehouse_cost ?? 0,
    new_warehouse_cost: proposed.total_warehouse_cost ?? 0,
    old_logistics_cost: baseline.total_logistics_cost ?? 0,
    new_logistics_cost: proposed.total_logistics_cost ?? 0,
    material_diffs: materialDiffs,
    routing_diffs: routingDiffs,
    warehouse_diffs: warehouseDiffs,
    logistics_diffs: logisticsDiffs,
  };
}

export {
  computeCostRollup,
  computeVarianceDecomposition,
  round2,
  round6,
};

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  Loader2,
  Package,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Truck,
  Warehouse,
  Wrench,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  computeCostRollup,
  computeVarianceDecomposition,
  round2,
} from "../../mock/costing/engine.js";
import {
  formatCurrency,
  formatSignedCurrency,
  formatSignedPct,
} from "../utils/formatters.js";
import { ErpImportModal } from "./ErpImportModal.jsx";
import { NodeInspectorDrawer } from "./NodeInspectorDrawer.jsx";

const EMPTY_LIST = [];


function computeFallbackStepCost(step, lotSize) {
  const lot = Math.max(1, lotSize ?? 1);
  const headcount = step?.labor_headcount ?? 1;
  const overheadDec = step?.labor_overhead_pct ?? 0;
  const setupLabor =
    ((step?.setup_time_min ?? 0) / 60) *
    (step?.labor_rate_per_hr ?? 0) *
    headcount /
    lot;
  const runLabor =
    ((step?.run_time_min ?? 0) / 60) *
    (step?.labor_rate_per_hr ?? 0) *
    headcount;
  const directLabor = (setupLabor + runLabor) * (1 + overheadDec);
  const machine =
    ((step?.machine_time_min ?? 0) / 60) * (step?.machine_rate_per_hr ?? 0);
  return {
    directLabor,
    machine,
    total: directLabor + machine,
  };
}

function computeWarehouseCost(wh) {
  if (!wh) return 0;
  const storage =
    ((wh.storage_days ?? 0) / 30) * (wh.storage_rate_per_unit_month ?? 0);
  return round2(
    storage +
      (wh.handling_cost_per_unit ?? 0) +
      (wh.packaging_cost_per_unit ?? 0),
  );
}

function computeNodeLogisticsCost(log, dutyBase) {
  if (!log) return 0;
  const lot = Math.max(1, log.shipment_lot_size ?? 1);
  const freight = (log.freight_cost_per_shipment ?? 0) / lot;
  const duty = (dutyBase ?? 0) * (log.customs_duty_pct ?? 0);
  return round2(freight + duty + (log.insurance_cost_per_unit ?? 0));
}

function flattenBomForCanvas(root) {
  const buyNodes = [];
  const subAssemblies = [];
  const visited = new Set();

  function walk(node, parentId, level, parentCumEffQty) {
    if (!node || typeof node !== "object") return;
    const qtyPer = level === 0 ? 1 : (node.qty_per ?? 0);
    const scrapRate = level === 0 ? 0 : (node.scrap_rate ?? 0);
    const effQty = qtyPer * (1 + scrapRate);
    const cumEffQty = parentCumEffQty * effQty;

    if (node.type === "BUY") {
      const unitCost = cumEffQty * (node.unit_price ?? 0);
      buyNodes.push({
        key: `${parentId}::${node.part_id}`,
        node,
        parentId,
        level,
        cumEffQty,
        extendedCost: round2(unitCost),
        partLogisticsCost: node.logistics
          ? round2(
              computeNodeLogisticsCost(node.logistics, node.unit_price ?? 0) *
                cumEffQty,
            )
          : 0,
      });
      return;
    }

    if (level > 0 && node.type === "MAKE") {
      let labor = 0;
      let machine = 0;
      for (const step of node.routing_steps ?? []) {
        const sc = computeFallbackStepCost(step, node.standard_lot_size);
        labor += sc.directLabor * cumEffQty;
        machine += sc.machine * cumEffQty;
      }
      subAssemblies.push({
        key: `${parentId}::${node.part_id}`,
        node,
        parentId,
        level,
        cumEffQty,
        directLaborCost: round2(labor),
        machineCost: round2(machine),
        totalRoutingCost: round2(labor + machine),
      });
    }

    if (node.part_id && visited.has(node.part_id)) return;
    if (node.part_id) visited.add(node.part_id);
    for (const child of node.children ?? []) {
      walk(child, node.part_id || "ROOT", level + 1, cumEffQty);
    }
    if (node.part_id) visited.delete(node.part_id);
  }

  if (root) {
    walk(root, "ROOT", 0, 1);
  }
  return { buyNodes, subAssemblies };
}

function extractSixPillarSummary(root, rollup, flat) {
  if (!root) {
    return {
      material: 0,
      labor: 0,
      machine: 0,
      warehouse: 0,
      logistics: 0,
      landed: 0,
      partLogisticsTotal: 0,
      rootLogisticsCost: 0,
      partLogisticsCount: 0,
    };
  }

  const material =
    rollup?.total_material_cost ??
    round2(flat.buyNodes.reduce((acc, b) => acc + b.extendedCost, 0));

  let fallbackLabor = 0;
  let fallbackMachine = 0;
  for (const sa of flat.subAssemblies) {
    fallbackLabor += sa.directLaborCost;
    fallbackMachine += sa.machineCost;
  }
  for (const step of root.routing_steps ?? []) {
    const sc = computeFallbackStepCost(step, root.standard_lot_size);
    fallbackLabor += sc.directLabor;
    fallbackMachine += sc.machine;
  }

  const labor = round2(
    rollup?.total_labor_cost ??
      rollup?.total_direct_labor_cost ??
      fallbackLabor,
  );
  const machine = round2(rollup?.total_machine_cost ?? fallbackMachine);

  const fallbackWh = computeWarehouseCost(root.warehouse);
  const warehouse = round2(rollup?.total_warehouse_cost ?? fallbackWh);

  const rootLogCost = computeNodeLogisticsCost(root.logistics, 0);
  const partLogItems = flat.buyNodes.filter((b) => Boolean(b.node.logistics));
  const partLogTotal = round2(
    partLogItems.reduce((acc, b) => acc + b.partLogisticsCost, 0),
  );
  const fallbackLog = round2(rootLogCost + partLogTotal);
  const logistics = round2(rollup?.total_logistics_cost ?? fallbackLog);

  const landed = round2(
    rollup?.unit_landed_cost ??
      rollup?.unit_standard_cost ??
      material + labor + machine + warehouse + logistics,
  );

  return {
    material,
    labor,
    machine,
    warehouse,
    logistics,
    landed,
    partLogisticsTotal: partLogTotal,
    rootLogisticsCost: rootLogCost,
    partLogisticsCount: partLogItems.length,
  };
}

function matchFindingsForCard(findings, kind, partId, opSeq = null) {
  return (findings ?? []).filter((f) => {
    const entity = String(f.entity_id ?? "");
    const field = String(f.field ?? "").toLowerCase();
    const targetType = String(f.target_type ?? "").toUpperCase();
    if (kind === "WAREHOUSE") {
      return (
        targetType === "WAREHOUSE" ||
        entity.toUpperCase() === "WAREHOUSE" ||
        field.includes("warehouse") ||
        field.includes("storage") ||
        field.includes("handling") ||
        field.includes("packaging")
      );
    }
    if (kind === "LOGISTICS") {
      return (
        targetType === "LOGISTICS" ||
        entity.toUpperCase() === "LOGISTICS" ||
        field.includes("logistics") ||
        field.includes("freight") ||
        field.includes("customs") ||
        field.includes("insurance") ||
        field.includes("shipment_lot_size")
      );
    }
    if (targetType === "WAREHOUSE" || targetType === "LOGISTICS") {
      return false;
    }
    if (kind === "ROUTING_OP") {
      if (!partId || !entity.includes(partId)) return false;
      if (opSeq === null || opSeq === undefined) return true;
      return (
        entity.includes(`Op ${opSeq}`) ||
        field.includes(`op ${opSeq}`.toLowerCase()) ||
        !entity.includes("/ Op")
      );
    }
    if (!partId) return false;
    return (
      entity === partId ||
      entity.startsWith(`${partId} `) ||
      entity.includes(`-> ${partId}`)
    );
  });
}

function deriveGateMeta(pipelineStatus, isRunning) {
  if (
    isRunning ||
    pipelineStatus === "QUEUED" ||
    pipelineStatus === "HARD_PASSED" ||
    pipelineStatus === "AI_PASSED" ||
    pipelineStatus === "COSTED" ||
    pipelineStatus === "INVESTIGATED" ||
    pipelineStatus === "RUNNING"
  ) {
    return {
      label: "Running",
      badgeClass: "bg-blue-50 text-[#1D4ED8] border-blue-200",
      dotClass: "bg-[#1D4ED8]",
    };
  }
  if (
    pipelineStatus === "BLOCKED_HARD_RULE" ||
    pipelineStatus === "BLOCKED_AI_SEMANTIC" ||
    pipelineStatus === "FAILED" ||
    pipelineStatus === "ERROR" ||
    pipelineStatus === "REJECTED"
  ) {
    return {
      label: "Blocked",
      badgeClass: "bg-red-50 text-red-700 border-red-200",
      dotClass: "bg-red-600",
    };
  }
  if (
    pipelineStatus === "AWAITING_FINANCE" ||
    pipelineStatus === "REVISION_REQUESTED"
  ) {
    return {
      label: "Review Required",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      dotClass: "bg-amber-500",
    };
  }
  if (pipelineStatus === "APPROVED") {
    return {
      label: "Approved",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      dotClass: "bg-emerald-600",
    };
  }
  return {
    label: "Draft",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  };
}

function findNodeInTreeById(root, partId) {
  if (!root || !partId) return null;
  const visited = new Set();
  function walk(cur) {
    if (!cur || typeof cur !== "object") return null;
    if (cur.part_id === partId) return cur;
    if (cur.part_id && visited.has(cur.part_id)) return null;
    if (cur.part_id) visited.add(cur.part_id);
    for (const child of cur.children ?? []) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  }
  return walk(root);
}

/** @param {import('../../configureSupport').CanvasProps} props */
export function IndustrialFlowCanvas({
  baseline,
  proposed,
  onChangeProposed,
  onResetProposed,
  findings = EMPTY_LIST,
  suggestions = EMPTY_LIST,
  pipelineStatus = null,
  isRunning = false,
  mode = "INPUT",
  onRunPipeline,
  submitting = false,
  onInjectAnomaly = undefined,
  onImportPayload,
  onApplySuggestion = undefined,
  title = "",
}) {
  const [filterMode, setFilterMode] = useState("CHANGED");
  const [zoom, setZoom] = useState(1);
  const [importOpen, setImportOpen] = useState(false);
  const [selection, setSelection] = useState(null);

  const stageRef = useRef(null);
  const nodeRefs = useRef(new Map());
  const [edges, setEdges] = useState([]);
  const [stageSize, setStageSize] = useState({ width: 1120, height: 520 });

  const registerNodeRef = useCallback((id) => {
    return (el) => {
      if (el) {
        nodeRefs.current.set(id, el);
      } else {
        nodeRefs.current.delete(id);
      }
    };
  }, []);

  const { baseRollup, propRollup, liveVariance } = useMemo(() => {
    let bRoll = null;
    let pRoll = null;
    let variance = null;
    try {
      if (baseline) bRoll = computeCostRollup(baseline);
    } catch {
      bRoll = null;
    }
    try {
      if (proposed) pRoll = computeCostRollup(proposed);
    } catch {
      pRoll = null;
    }
    try {
      if (bRoll && pRoll) {
        variance = computeVarianceDecomposition(bRoll, pRoll);
      }
    } catch {
      variance = null;
    }
    return { baseRollup: bRoll, propRollup: pRoll, liveVariance: variance };
  }, [baseline, proposed]);

  const baseFlat = useMemo(() => flattenBomForCanvas(baseline), [baseline]);
  const propFlat = useMemo(() => flattenBomForCanvas(proposed), [proposed]);

  const baseSummary = useMemo(
    () => extractSixPillarSummary(baseline, baseRollup, baseFlat),
    [baseline, baseRollup, baseFlat],
  );
  const propSummary = useMemo(
    () => extractSixPillarSummary(proposed, propRollup, propFlat),
    [proposed, propRollup, propFlat],
  );

  const landedDelta = round2(propSummary.landed - baseSummary.landed);
  const landedDeltaPct =
    baseSummary.landed > 0
      ? round2((landedDelta / baseSummary.landed) * 100)
      : 0;

  const isModified = useMemo(() => {
    if (!baseline || !proposed) return false;
    try {
      return JSON.stringify(baseline) !== JSON.stringify(proposed);
    } catch {
      return true;
    }
  }, [baseline, proposed]);

  const baseBuyMap = useMemo(() => {
    const map = new Map();
    for (const b of baseFlat.buyNodes) map.set(b.key, b);
    return map;
  }, [baseFlat]);

  const baseSaMap = useMemo(() => {
    const map = new Map();
    for (const s of baseFlat.subAssemblies) map.set(s.key, s);
    return map;
  }, [baseFlat]);

  const baseRootStepMap = useMemo(() => {
    const map = new Map();
    for (const s of baseline?.routing_steps ?? []) {
      map.set(Number(s.op_seq), s);
    }
    return map;
  }, [baseline]);

  const rootSteps = useMemo(() => proposed?.routing_steps ?? [], [proposed]);

  const buyCards = useMemo(() => {
    return propFlat.buyNodes.map((item) => {
      const baseItem = baseBuyMap.get(item.key) ?? null;
      const delta = baseItem
        ? round2(item.extendedCost - baseItem.extendedCost)
        : item.extendedCost;
      const changed =
        !baseItem ||
        Math.abs(delta) > 0.005 ||
        item.node.revision !== baseItem.node.revision ||
        item.node.material_spec !== baseItem.node.material_spec ||
        item.node.uom !== baseItem.node.uom ||
        JSON.stringify(item.node.logistics ?? null) !==
          JSON.stringify(baseItem.node.logistics ?? null);
      const cardFindings = matchFindingsForCard(
        findings,
        "BUY_PART",
        item.node.part_id,
      );
      return {
        ...item,
        id: `buy::${item.key}`,
        baseItem,
        delta,
        changed,
        findings: cardFindings,
        blocked: cardFindings.some((f) => f.severity === "BLOCK"),
      };
    });
  }, [propFlat.buyNodes, baseBuyMap, findings]);

  const subAssemblyCards = useMemo(() => {
    return propFlat.subAssemblies.map((item) => {
      const baseItem = baseSaMap.get(item.key) ?? null;
      const delta = baseItem
        ? round2(item.totalRoutingCost - baseItem.totalRoutingCost)
        : item.totalRoutingCost;
      const changed =
        !baseItem ||
        Math.abs(delta) > 0.005 ||
        item.node.standard_lot_size !== baseItem.node.standard_lot_size ||
        (item.node.routing_steps?.length ?? 0) !==
          (baseItem.node.routing_steps?.length ?? 0);
      const cardFindings = matchFindingsForCard(
        findings,
        "SUB_ASSEMBLY",
        item.node.part_id,
      );
      return {
        ...item,
        id: `sa::${item.key}`,
        baseItem,
        delta,
        changed,
        findings: cardFindings,
        blocked: cardFindings.some((f) => f.severity === "BLOCK"),
      };
    });
  }, [propFlat.subAssemblies, baseSaMap, findings]);

  const routingCards = useMemo(() => {
    return rootSteps.map((step) => {
      const sc = computeFallbackStepCost(step, proposed?.standard_lot_size);
      const baseStep = baseRootStepMap.get(Number(step.op_seq)) ?? null;
      const baseSc = baseStep
        ? computeFallbackStepCost(baseStep, baseline?.standard_lot_size)
        : null;
      const delta = baseSc ? round2(sc.total - baseSc.total) : round2(sc.total);
      const changed = !baseStep || Math.abs(delta) > 0.005;
      const cardFindings = matchFindingsForCard(
        findings,
        "ROUTING_OP",
        proposed?.part_id,
        step.op_seq,
      );
      return {
        id: `op::${step.op_seq}`,
        step,
        baseStep,
        cost: round2(sc.total),
        directLabor: round2(sc.directLabor),
        machine: round2(sc.machine),
        delta,
        changed,
        findings: cardFindings,
        blocked: cardFindings.some((f) => f.severity === "BLOCK"),
      };
    });
  }, [
    rootSteps,
    proposed?.standard_lot_size,
    proposed?.part_id,
    baseRootStepMap,
    baseline?.standard_lot_size,
    findings,
  ]);

  const warehouseCard = useMemo(() => {
    const delta = round2(propSummary.warehouse - baseSummary.warehouse);
    const changed =
      Math.abs(delta) > 0.005 ||
      JSON.stringify(proposed?.warehouse ?? null) !==
        JSON.stringify(baseline?.warehouse ?? null);
    const cardFindings = matchFindingsForCard(findings, "WAREHOUSE", "WAREHOUSE");
    return {
      id: "pillar::WAREHOUSE",
      cost: propSummary.warehouse,
      delta,
      changed,
      findings: cardFindings,
      blocked: cardFindings.some((f) => f.severity === "BLOCK"),
    };
  }, [
    propSummary.warehouse,
    baseSummary.warehouse,
    proposed?.warehouse,
    baseline?.warehouse,
    findings,
  ]);

  const logisticsCard = useMemo(() => {
    const delta = round2(propSummary.logistics - baseSummary.logistics);
    const changed =
      Math.abs(delta) > 0.005 ||
      JSON.stringify(proposed?.logistics ?? null) !==
        JSON.stringify(baseline?.logistics ?? null) ||
      buyCards.some((b) => b.changed && b.node.logistics);
    const cardFindings = matchFindingsForCard(findings, "LOGISTICS", "LOGISTICS");
    return {
      id: "pillar::LOGISTICS",
      cost: propSummary.logistics,
      delta,
      changed,
      findings: cardFindings,
      blocked: cardFindings.some((f) => f.severity === "BLOCK"),
    };
  }, [
    propSummary.logistics,
    baseSummary.logistics,
    proposed?.logistics,
    baseline?.logistics,
    buyCards,
    findings,
  ]);

  const visibleBuyCards =
    filterMode === "CHANGED"
      ? buyCards.filter((c) => c.changed || c.findings.length > 0)
      : buyCards;
  const visibleSaCards =
    filterMode === "CHANGED"
      ? subAssemblyCards.filter((c) => c.changed || c.findings.length > 0)
      : subAssemblyCards;
  const visibleRoutingCards =
    filterMode === "CHANGED"
      ? routingCards.filter((c) => c.changed || c.findings.length > 0)
      : routingCards;
  const showPassThrough =
    subAssemblyCards.length === 0 && filterMode === "ALL";
  const showWarehouseCard =
    filterMode === "ALL" ||
    warehouseCard.changed ||
    warehouseCard.findings.length > 0;
  const showLogisticsCard =
    filterMode === "ALL" ||
    logisticsCard.changed ||
    logisticsCard.findings.length > 0;

  const edgeSpecs = useMemo(() => {
    const specs = [];
    const firstRoutingId = visibleRoutingCards[0]?.id ?? null;
    const fallbackLane4Id = showWarehouseCard
      ? warehouseCard.id
      : showLogisticsCard
        ? logisticsCard.id
        : "pillar::LANDED";

    const saByPartId = new Map();
    for (const sa of visibleSaCards) {
      saByPartId.set(sa.node.part_id, sa);
    }

    for (const buy of visibleBuyCards) {
      const parentSa = saByPartId.get(buy.parentId);
      let targetId = null;
      let targetBlocked = false;
      let targetChanged = false;

      if (parentSa) {
        targetId = parentSa.id;
        targetBlocked = parentSa.blocked;
        targetChanged = parentSa.changed;
      } else if (showPassThrough) {
        targetId = "sa::PASSTHROUGH";
      } else if (firstRoutingId) {
        targetId = firstRoutingId;
        targetBlocked = visibleRoutingCards[0].blocked;
        targetChanged = visibleRoutingCards[0].changed;
      } else {
        targetId = fallbackLane4Id;
      }

      if (targetId) {
        const active = buy.changed || targetChanged || isRunning;
        const blocked = buy.blocked || targetBlocked;
        specs.push({
          key: `${buy.id}->${targetId}`,
          from: buy.id,
          to: targetId,
          active,
          blocked,
          label: active || blocked ? `${formatCurrency(buy.extendedCost)}/u` : null,
        });
      }
    }

    if (showPassThrough && visibleBuyCards.length > 0) {
      const lane3Targets =
        visibleRoutingCards.length > 0
          ? [visibleRoutingCards[0]]
          : [];
      for (const r of lane3Targets) {
        const active = r.changed || isRunning;
        specs.push({
          key: `sa::PASSTHROUGH->${r.id}`,
          from: "sa::PASSTHROUGH",
          to: r.id,
          active,
          blocked: r.blocked,
          label: null,
        });
      }
    }

    for (const sa of visibleSaCards) {
      const targets =
        visibleRoutingCards.length > 0
          ? visibleRoutingCards.slice(0, 2)
          : [];
      if (targets.length === 0) {
        specs.push({
          key: `${sa.id}->${fallbackLane4Id}`,
          from: sa.id,
          to: fallbackLane4Id,
          active: sa.changed || isRunning,
          blocked: sa.blocked,
          label:
            sa.changed || sa.blocked
              ? `${formatCurrency(sa.totalRoutingCost)}/u`
              : null,
        });
      } else {
        for (const r of targets) {
          const active = sa.changed || r.changed || isRunning;
          const blocked = sa.blocked || r.blocked;
          specs.push({
            key: `${sa.id}->${r.id}`,
            from: sa.id,
            to: r.id,
            active,
            blocked,
            label:
              sa.changed || sa.blocked
                ? `${formatCurrency(sa.totalRoutingCost)}/u`
                : null,
          });
        }
      }
    }

    const lane4Targets = [];
    if (showWarehouseCard) lane4Targets.push(warehouseCard);
    if (showLogisticsCard) lane4Targets.push(logisticsCard);

    for (const r of visibleRoutingCards) {
      if (lane4Targets.length === 0) {
        specs.push({
          key: `${r.id}->pillar::LANDED`,
          from: r.id,
          to: "pillar::LANDED",
          active: r.changed || isRunning,
          blocked: r.blocked,
          label: r.changed || r.blocked ? `${formatCurrency(r.cost)}/u` : null,
        });
      } else {
        for (const l4 of lane4Targets) {
          const active = r.changed || l4.changed || isRunning;
          const blocked = r.blocked || l4.blocked;
          specs.push({
            key: `${r.id}->${l4.id}`,
            from: r.id,
            to: l4.id,
            active,
            blocked,
            label: r.changed || r.blocked ? `${formatCurrency(r.cost)}/u` : null,
          });
        }
      }
    }

    for (const l4 of lane4Targets) {
      const active = l4.changed || isRunning;
      const blocked = l4.blocked;
      specs.push({
        key: `${l4.id}->pillar::LANDED`,
        from: l4.id,
        to: "pillar::LANDED",
        active,
        blocked,
        label: active || blocked ? `${formatCurrency(l4.cost)}/u` : null,
      });
    }

    return specs;
  }, [
    visibleBuyCards,
    visibleSaCards,
    visibleRoutingCards,
    showPassThrough,
    showWarehouseCard,
    showLogisticsCard,
    warehouseCard,
    logisticsCard,
    isRunning,
  ]);

  const measureEdges = useCallback(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width === 0) return;

    const measured = [];
    for (const spec of edgeSpecs) {
      const fromEl = nodeRefs.current.get(spec.from);
      const toEl = nodeRefs.current.get(spec.to);
      if (!fromEl || !toEl) continue;

      const fromRect = fromEl.getBoundingClientRect();
      const toRect = toEl.getBoundingClientRect();

      const x1 = (fromRect.right - stageRect.left) / zoom;
      const y1 = (fromRect.top + fromRect.height / 2 - stageRect.top) / zoom;
      const x2 = (toRect.left - stageRect.left) / zoom;
      const y2 = (toRect.top + toRect.height / 2 - stageRect.top) / zoom;

      const dx = Math.max(28, Math.abs(x2 - x1) * 0.45);
      const path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;

      measured.push({
        ...spec,
        path,
        mx,
        my,
      });
    }

    const nextWidth = stageEl.scrollWidth;
    const nextHeight = stageEl.scrollHeight;
    setStageSize((prev) =>
      prev.width === nextWidth && prev.height === nextHeight
        ? prev
        : { width: nextWidth, height: nextHeight },
    );
    setEdges((prev) => {
      if (prev.length === measured.length) {
        let same = true;
        for (let i = 0; i < prev.length; i++) {
          const a = prev[i];
          const b = measured[i];
          if (
            a.key !== b.key ||
            a.path !== b.path ||
            a.active !== b.active ||
            a.blocked !== b.blocked ||
            a.label !== b.label
          ) {
            same = false;
            break;
          }
        }
        if (same) return prev;
      }
      return measured;
    });
  }, [edgeSpecs, zoom]);

  useLayoutEffect(() => {
    measureEdges();
  }, [measureEdges]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;
    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        measureEdges();
      });
      observer.observe(stageEl);
    }
    window.addEventListener("resize", measureEdges);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measureEdges);
    };
  }, [measureEdges]);

  const resolvedSelection = useMemo(() => {
    if (!selection || !proposed) return null;
    if (selection.kind === "WAREHOUSE" || selection.kind === "LOGISTICS") {
      return {
        nodeKind: selection.kind,
        node: proposed,
        baselineNode: baseline,
        opSeq: null,
      };
    }
    if (selection.kind === "ROUTING_OP") {
      return {
        nodeKind: "ROUTING_OP",
        node: proposed,
        baselineNode: baseline,
        opSeq: selection.opSeq,
      };
    }
    const target = findNodeInTreeById(proposed, selection.partId);
    if (!target) return null;
    const baseTarget = findNodeInTreeById(baseline, selection.partId);
    return {
      nodeKind: selection.kind,
      node: target,
      baselineNode: baseTarget,
      opSeq: null,
    };
  }, [selection, proposed, baseline]);

  function handleAddRootOp() {
    if (!proposed || !onChangeProposed) return;
    const draft = structuredClone(proposed);
    const existing = draft.routing_steps ?? [];
    const maxSeq = existing.reduce(
      (m, s) => Math.max(m, Number(s.op_seq) || 0),
      0,
    );
    const nextSeq = maxSeq + 10;
    draft.routing_steps = [
      ...existing,
      {
        op_seq: nextSeq,
        op_name: "Additional QC / Assembly Op",
        work_center: "WC-ASM-01",
        setup_time_min: 15,
        run_time_min: 5,
        machine_time_min: 0,
        labor_rate_per_hr: 30,
        labor_headcount: 1,
        labor_overhead_pct: 0,
        machine_rate_per_hr: 0,
      },
    ];
    onChangeProposed(draft);
    setSelection({ kind: "ROUTING_OP", partId: draft.part_id, opSeq: nextSeq });
  }

  const gateMeta = deriveGateMeta(pipelineStatus, isRunning);
  const deltaBadgeTone =
    landedDelta > 0.005
      ? Math.abs(landedDeltaPct) >= 5
        ? "bg-red-50 text-red-700 border-red-200"
        : "bg-amber-50 text-amber-700 border-amber-200"
      : landedDelta < -0.005
        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
        : "bg-slate-100 text-slate-700 border-slate-200";

  const pillarTotal = Math.max(
    0.01,
    propSummary.material +
      propSummary.labor +
      propSummary.machine +
      propSummary.warehouse +
      propSummary.logistics,
  );
  const pillarSegments = [
    {
      key: "Mat",
      value: propSummary.material,
      color: "bg-[#1D4ED8]",
    },
    {
      key: "Labor",
      value: propSummary.labor,
      color: "bg-slate-700",
    },
    {
      key: "Mach",
      value: propSummary.machine,
      color: "bg-slate-400",
    },
    {
      key: "WH",
      value: propSummary.warehouse,
      color: "bg-amber-500",
    },
    {
      key: "Log",
      value: propSummary.logistics,
      color: "bg-emerald-600",
    },
  ];

  const currentPayload = useMemo(
    () => ({
      title: title || `${proposed?.part_id || "BOM"} Revision`,
      baseline,
      proposed,
    }),
    [title, baseline, proposed],
  );

  return (
    <section
      aria-label="Interactive Industrial Flow Canvas"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col"
    >
      {/* Top Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-slate-900">
                {proposed?.part_id || "BOM"}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                {"\u00B7"}
              </span>
              <span className="font-mono text-xs text-slate-600">
                {baseline?.revision || "Base"} {"\u2192"}{" "}
                {proposed?.revision || "Proposed"}
              </span>
            </div>
            {(title || proposed?.part_name) && (
              <div className="text-[13px] text-slate-500 truncate">
                {title || proposed?.part_name}
              </div>
            )}
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-mono tabular-nums font-semibold ${deltaBadgeTone}`}
          >
            <span>{formatCurrency(propSummary.landed)}/u</span>
            <span className="opacity-60">{"\u00B7"}</span>
            <span>
              {formatSignedCurrency(landedDelta)} /{" "}
              {formatSignedPct(landedDeltaPct)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md"
            role="group"
            aria-label="Node visibility filter"
          >
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-colors cursor-pointer ${
                filterMode === "ALL"
                  ? "bg-white text-slate-900 font-semibold border border-slate-200"
                  : "text-slate-600 font-medium hover:text-slate-900 border border-transparent"
              }`}
            >
              <span>All Nodes</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("CHANGED")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded transition-colors cursor-pointer ${
                filterMode === "CHANGED"
                  ? "bg-white text-[#1D4ED8] font-semibold border border-slate-200"
                  : "text-slate-600 font-medium hover:text-slate-900 border border-transparent"
              }`}
            >
              <Filter className="h-3 w-3" aria-hidden="true" />
              <span>Changed &amp; Flagged</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setZoom((z) => (z === 1 ? 0.85 : 1))}
            title="Toggle canvas zoom"
            className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-mono tabular-nums font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {zoom === 1 ? (
              <ZoomOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            ) : (
              <ZoomIn className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>{Math.round(zoom * 100)}%</span>
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>ERP Import / Export</span>
          </button>

          {isModified && onResetProposed && (
            <button
              type="button"
              onClick={onResetProposed}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}

          {onInjectAnomaly && (
            <button
              type="button"
              disabled={submitting || isRunning}
              onClick={onInjectAnomaly}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-amber-800 bg-amber-50/70 border border-amber-200 rounded-md hover:bg-amber-100/70 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>Randomise Changes</span>
            </button>
          )}

          {onRunPipeline && (
            <button
              type="button"
              disabled={submitting || isRunning || !proposed}
              onClick={onRunPipeline}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-blue-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting || isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {submitting || isRunning
                  ? "Running Gate..."
                  : mode === "REVIEW"
                    ? "Re-Run Pipeline"
                    : "Run Costing"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Flow Canvas + Docked Inspector */}
      <div className="flex flex-col xl:flex-row min-h-[540px] relative">
        <div className="flex-1 min-w-0 overflow-x-auto overflow-y-auto flow-dot-grid p-5">
          <div
            style={{
              height: zoom < 1 ? `${Math.round(stageSize.height * zoom)}px` : undefined,
            }}
          >
            <div
              ref={stageRef}
              style={{
                transform: zoom === 1 ? undefined : `scale(${zoom})`,
                transformOrigin: "top left",
              }}
              className="relative min-w-[1060px] grid grid-cols-5 gap-12 items-start"
            >
              {/* Measured SVG Cubic-Bezier Connectors */}
              <svg
                width={stageSize.width}
                height={stageSize.height}
                className="absolute inset-0 pointer-events-none z-0 overflow-visible"
                aria-hidden="true"
              >
                {edges.map((edge) => {
                  const strokeColor = edge.blocked
                    ? "#DC2626"
                    : edge.active
                      ? "#1D4ED8"
                      : "#CBD5E1";
                  return (
                    <g key={edge.key}>
                      <path
                        d={edge.path}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={edge.blocked || edge.active ? 2 : 1.5}
                        className={isRunning ? "flow-edge-running" : undefined}
                      />
                      {edge.label && (
                        <g transform={`translate(${edge.mx}, ${edge.my})`}>
                          <rect
                            x={-26}
                            y={-9}
                            width={52}
                            height={18}
                            rx={4}
                            fill="#FFFFFF"
                            stroke={edge.blocked ? "#FCA5A5" : "#BFDBFE"}
                            strokeWidth={1}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={10}
                            fontFamily="var(--font-mono)"
                            fontWeight={600}
                            fill={edge.blocked ? "#B91C1C" : "#1D4ED8"}
                          >
                            {edge.label}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Lane 1: Purchased Materials */}
              <div className="relative z-10 space-y-3">
                <LaneHeader
                  icon={Package}
                  title="Purchased Materials"
                  subtitle={`${visibleBuyCards.length} item${visibleBuyCards.length === 1 ? "" : "s"}`}
                  metric={formatCurrency(propSummary.material)}
                />
                {visibleBuyCards.length === 0 ? (
                  <EmptyLaneNotice text="No matching purchased parts." />
                ) : (
                  visibleBuyCards.map((card) => {
                    const selected =
                      selection?.kind === "BUY_PART" &&
                      selection?.partId === card.node.part_id;
                    return (
                      <FlowNodeCard
                        key={card.id}
                        cardRef={registerNodeRef(card.id)}
                        selected={selected}
                        blocked={card.blocked}
                        changed={card.changed}
                        hasRightPort
                        onClick={() =>
                          setSelection({
                            kind: "BUY_PART",
                            partId: card.node.part_id,
                          })
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                            {card.node.part_id}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                            {formatCurrency(card.extendedCost)}/u
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 truncate mt-0.5">
                          {card.node.part_name}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[13px] font-mono tabular-nums text-slate-500">
                          <span>
                            {card.node.qty_per} {card.node.uom} {"\u00D7"}{" "}
                            {formatCurrency(card.node.unit_price ?? 0)}
                          </span>
                          {(card.node.scrap_rate ?? 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                              {Math.round(card.node.scrap_rate * 100)}% scrap
                            </span>
                          )}
                        </div>
                        {card.node.logistics && (
                          <div className="mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50/70 text-[13px] font-mono tabular-nums text-[#1D4ED8]">
                            <Truck className="h-3 w-3" aria-hidden="true" />
                            <span>
                              +{formatCurrency(card.partLogisticsCost)}/u{" "}
                              {card.node.logistics.freight_mode || "Freight"}
                            </span>
                          </div>
                        )}
                        <CardFooterFlags
                          delta={card.delta}
                          changed={card.changed}
                          findings={card.findings}
                        />
                      </FlowNodeCard>
                    );
                  })
                )}
              </div>

              {/* Lane 2: Sub-Assembly & Shop Floor */}
              <div className="relative z-10 space-y-3">
                <LaneHeader
                  icon={Boxes}
                  title="Sub-Assembly & Shop"
                  subtitle={`${visibleSaCards.length} sub-assm`}
                />
                {showPassThrough ? (
                  <div
                    ref={registerNodeRef("sa::PASSTHROUGH")}
                    className="relative rounded-lg border border-dashed border-slate-300 bg-white p-3.5 text-xs"
                  >
                    <PortDot side="left" />
                    <PortDot side="right" />
                    <div className="font-semibold text-slate-800">
                      Direct-to-Final Pass-Through
                    </div>
                    <p className="text-[13px] text-slate-500 mt-1 leading-relaxed">
                      No intermediate sub-assemblies. Purchased materials feed directly into final assembly operations.
                    </p>
                  </div>
                ) : visibleSaCards.length === 0 ? (
                  <EmptyLaneNotice text="No matching sub-assemblies." />
                ) : (
                  visibleSaCards.map((card) => {
                    const selected =
                      selection?.kind === "SUB_ASSEMBLY" &&
                      selection?.partId === card.node.part_id;
                    return (
                      <FlowNodeCard
                        key={card.id}
                        cardRef={registerNodeRef(card.id)}
                        selected={selected}
                        blocked={card.blocked}
                        changed={card.changed}
                        hasLeftPort
                        hasRightPort
                        onClick={() =>
                          setSelection({
                            kind: "SUB_ASSEMBLY",
                            partId: card.node.part_id,
                          })
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                            {card.node.part_id}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                            {formatCurrency(card.totalRoutingCost)}/u
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 truncate mt-0.5">
                          {card.node.part_name}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[13px] font-mono tabular-nums text-slate-600 bg-[#F8FAFC] border border-slate-200 rounded p-1.5">
                          <div>
                            <span className="text-slate-400 font-sans">Labor </span>
                            {formatCurrency(card.directLaborCost)}
                          </div>
                          <div>
                            <span className="text-slate-400 font-sans">Mach </span>
                            {formatCurrency(card.machineCost)}
                          </div>
                        </div>
                        <div className="mt-1.5 text-[13px] font-mono tabular-nums text-slate-500">
                          Lot {card.node.standard_lot_size ?? 100} {"\u00B7"}{" "}
                          {card.node.routing_steps?.length ?? 0} op(s)
                        </div>
                        <CardFooterFlags
                          delta={card.delta}
                          changed={card.changed}
                          findings={card.findings}
                        />
                      </FlowNodeCard>
                    );
                  })
                )}
              </div>

              {/* Lane 3: Final Assembly & QC */}
              <div className="relative z-10 space-y-3">
                <LaneHeader
                  icon={Wrench}
                  title="Final Assembly & QC"
                  subtitle={`${visibleRoutingCards.length} op${visibleRoutingCards.length === 1 ? "" : "s"}`}
                />
                {visibleRoutingCards.length === 0 ? (
                  <EmptyLaneNotice text="No matching routing operations." />
                ) : (
                  visibleRoutingCards.map((card) => {
                    const selected =
                      selection?.kind === "ROUTING_OP" &&
                      Number(selection?.opSeq) === Number(card.step.op_seq);
                    return (
                      <FlowNodeCard
                        key={card.id}
                        cardRef={registerNodeRef(card.id)}
                        selected={selected}
                        blocked={card.blocked}
                        changed={card.changed}
                        hasLeftPort
                        hasRightPort
                        onClick={() =>
                          setSelection({
                            kind: "ROUTING_OP",
                            partId: proposed?.part_id,
                            opSeq: card.step.op_seq,
                          })
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-900">
                            Op {card.step.op_seq}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                            {formatCurrency(card.cost)}/u
                          </span>
                        </div>
                        <div className="text-xs text-slate-700 truncate mt-0.5">
                          {card.step.op_name}
                        </div>
                        <div className="mt-1.5 text-[13px] font-mono tabular-nums text-slate-500">
                          {card.step.work_center || "WC"} {"\u00B7"} Run{" "}
                          {card.step.run_time_min ?? 0}m {"\u00B7"} Mach{" "}
                          {card.step.machine_time_min ?? 0}m
                        </div>
                        <CardFooterFlags
                          delta={card.delta}
                          changed={card.changed}
                          findings={card.findings}
                        />
                      </FlowNodeCard>
                    );
                  })
                )}

                {mode === "INPUT" && onChangeProposed && (
                  <button
                    type="button"
                    onClick={handleAddRootOp}
                    className="w-full h-8 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#1D4ED8] bg-white border border-dashed border-blue-300 rounded-md hover:bg-blue-50/60 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Op</span>
                  </button>
                )}
              </div>

              {/* Lane 4: Warehouse & Logistics */}
              <div className="relative z-10 space-y-3">
                <LaneHeader
                  icon={Warehouse}
                  title="Warehouse & Logistics"
                  subtitle={formatCurrency(
                    round2(propSummary.warehouse + propSummary.logistics),
                  )}
                />
                {showWarehouseCard && (
                  <FlowNodeCard
                    cardRef={registerNodeRef(warehouseCard.id)}
                    selected={selection?.kind === "WAREHOUSE"}
                    blocked={warehouseCard.blocked}
                    changed={warehouseCard.changed}
                    hasLeftPort
                    hasRightPort
                    onClick={() =>
                      setSelection({
                        kind: "WAREHOUSE",
                        partId: proposed?.part_id,
                      })
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <Warehouse className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                        <span>Warehouse &amp; Handling</span>
                      </span>
                      <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {formatCurrency(warehouseCard.cost)}/u
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[13px] font-mono tabular-nums text-slate-500">
                      <span>
                        {proposed?.warehouse?.storage_type || "STANDARD"}
                      </span>
                      <span>{proposed?.warehouse?.storage_days ?? 0}d dwell</span>
                    </div>
                    <CardFooterFlags
                      delta={warehouseCard.delta}
                      changed={warehouseCard.changed}
                      findings={warehouseCard.findings}
                    />
                  </FlowNodeCard>
                )}

                {showLogisticsCard && (
                  <FlowNodeCard
                    cardRef={registerNodeRef(logisticsCard.id)}
                    selected={selection?.kind === "LOGISTICS"}
                    blocked={logisticsCard.blocked}
                    changed={logisticsCard.changed}
                    hasLeftPort
                    hasRightPort
                    onClick={() =>
                      setSelection({
                        kind: "LOGISTICS",
                        partId: proposed?.part_id,
                      })
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <Truck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Logistics &amp; Freight</span>
                      </span>
                      <span className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {formatCurrency(logisticsCard.cost)}/u
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[13px] font-mono tabular-nums text-slate-500">
                      <span>
                        {proposed?.logistics?.freight_mode || "LOCAL / NONE"}
                      </span>
                      <span>
                        {proposed?.logistics
                          ? `${formatCurrency(proposed.logistics.freight_cost_per_shipment ?? 0)}/${proposed.logistics.shipment_lot_size ?? 100}u`
                          : "Click to configure"}
                      </span>
                    </div>
                    {propSummary.partLogisticsCount > 0 && (
                      <div className="mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50/70 text-[13px] font-mono tabular-nums text-[#1D4ED8]">
                        <span>
                          +{propSummary.partLogisticsCount} part surcharge (
                          {formatCurrency(propSummary.partLogisticsTotal)}/u)
                        </span>
                      </div>
                    )}
                    <CardFooterFlags
                      delta={logisticsCard.delta}
                      changed={logisticsCard.changed}
                      findings={logisticsCard.findings}
                    />
                  </FlowNodeCard>
                )}

                {!showWarehouseCard && !showLogisticsCard && (
                  <EmptyLaneNotice text="No warehouse or logistics changes." />
                )}
              </div>

              {/* Lane 5: Landed Unit Cost & ECO Gate */}
              <div className="relative z-10 space-y-3">
                <LaneHeader title="Landed Cost & Gate" subtitle="Terminal" />
                <div
                  ref={registerNodeRef("pillar::LANDED")}
                  className="relative rounded-lg border border-slate-200 bg-white p-4 space-y-3"
                >
                  <PortDot side="left" active={isModified || isRunning} />

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      Unit Landed Cost
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[13px] font-semibold ${gateMeta.badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${gateMeta.dotClass}`}
                        aria-hidden="true"
                      />
                      {gateMeta.label}
                    </span>
                  </div>

                  <div>
                    <div className="text-2xl font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(propSummary.landed)}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs font-mono tabular-nums">
                      <span className="text-slate-500">
                        vs {formatCurrency(baseSummary.landed)}
                      </span>
                      <span
                        className={`font-semibold ${
                          landedDelta > 0.005
                            ? Math.abs(landedDeltaPct) >= 5
                              ? "text-red-700"
                              : "text-amber-700"
                            : landedDelta < -0.005
                              ? "text-emerald-700"
                              : "text-slate-500"
                        }`}
                      >
                        ({formatSignedCurrency(landedDelta)} /{" "}
                        {formatSignedPct(landedDeltaPct)})
                      </span>
                    </div>
                  </div>

                  {/* 5-Pillar Stacked Micro-Bar */}
                  <div className="space-y-1.5 pt-1 border-t border-slate-100">
                    <div className="h-2 w-full rounded-sm overflow-hidden flex bg-slate-100">
                      {pillarSegments.map((seg) => {
                        const pct = (seg.value / pillarTotal) * 100;
                        if (pct <= 0) return null;
                        return (
                          <div
                            key={seg.key}
                            style={{ width: `${pct}%` }}
                            className={`h-full ${seg.color}`}
                            title={`${seg.key}: ${formatCurrency(seg.value)}`}
                          />
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-5 gap-1 text-[12px] font-mono tabular-nums text-slate-600">
                      {pillarSegments.map((seg) => (
                        <div key={seg.key} className="truncate">
                          <div className="text-slate-400 font-sans">{seg.key}</div>
                          <div className="font-semibold text-slate-800">
                            {formatCurrency(seg.value)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {liveVariance && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[13px] text-slate-500 font-mono tabular-nums">
                      <span>Residual</span>
                      <span className="text-emerald-700 font-semibold">
                        {formatCurrency(liveVariance.reconciliation_residual ?? 0)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Docked Inspector (Desktop xl+ split, Mobile/Tablet drawer overlay) */}
        {resolvedSelection && (
          <>
            <div
              className="fixed inset-0 bg-slate-900/30 z-30 xl:hidden"
              onClick={() => setSelection(null)}
            />
            <div className="fixed inset-y-0 right-0 z-40 w-full max-w-[390px] bg-white border-l border-slate-200 xl:static xl:z-auto xl:w-[390px] xl:shrink-0">
              <NodeInspectorDrawer
                node={resolvedSelection.node}
                baselineNode={resolvedSelection.baselineNode}
                nodeKind={resolvedSelection.nodeKind}
                opSeq={resolvedSelection.opSeq}
                proposed={proposed}
                baseline={baseline}
                onChangeProposed={onChangeProposed}
                onClose={() => setSelection(null)}
                findings={findings}
                suggestions={suggestions}
                onApplySuggestion={onApplySuggestion}
              />
            </div>
          </>
        )}
      </div>

      <ErpImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        currentPayload={currentPayload}
        onImportPayload={(parsed) => onImportPayload?.(parsed)}
      />
    </section>
  );
}

function LaneHeader({ icon: Icon, title, subtitle, metric }) {
  return (
    <div className="px-2.5 py-2 rounded-md border border-slate-200 bg-white flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        {Icon && (
          <Icon className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
        )}
        <span className="text-xs font-semibold text-slate-900 truncate">
          {title}
        </span>
      </div>
      <span className="text-[13px] font-mono tabular-nums text-slate-500 shrink-0">
        {metric || subtitle}
      </span>
    </div>
  );
}

function EmptyLaneNotice({ text }) {
  return (
    <div className="p-3 rounded-lg border border-dashed border-slate-300 bg-white/80 text-[13px] text-slate-500 text-center">
      {text}
    </div>
  );
}

function PortDot({ side, active = false, blocked = false }) {
  const tone = blocked
    ? "border-red-600 bg-red-100"
    : active
      ? "border-[#1D4ED8] bg-blue-100"
      : "border-slate-300 bg-white";
  return (
    <span
      aria-hidden="true"
      className={`absolute top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full border-2 ${tone} ${
        side === "left" ? "-left-1.5" : "-right-1.5"
      }`}
    />
  );
}

function FlowNodeCard({
  children,
  cardRef,
  selected,
  blocked,
  changed,
  hasLeftPort = false,
  hasRightPort = false,
  onClick,
}) {
  const borderClass = blocked
    ? "border-red-300 bg-red-50/20 hover:border-red-400"
    : selected
      ? "border-[#1D4ED8] bg-blue-50/25 ring-2 ring-[#1D4ED8]/15"
      : changed
        ? "border-[#1D4ED8]/55 bg-white hover:border-[#1D4ED8]"
        : "border-slate-200 bg-white hover:border-slate-300";

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={onClick}
      className={`relative w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${borderClass}`}
    >
      {hasLeftPort && <PortDot side="left" active={changed} blocked={blocked} />}
      {hasRightPort && (
        <PortDot side="right" active={changed} blocked={blocked} />
      )}
      {children}
    </button>
  );
}

function CardFooterFlags({ delta, changed, findings }) {
  const hasFindings = findings && findings.length > 0;
  const hasDelta = Math.abs(delta) > 0.005;
  if (!hasFindings && !hasDelta && !changed) return null;

  const isBlock = findings?.some((f) => f.severity === "BLOCK");

  return (
    <div className="mt-2 pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5 text-[13px]">
      {hasFindings ? (
        <span
          className={`inline-flex items-center gap-1 font-medium ${
            isBlock ? "text-red-700" : "text-amber-700"
          }`}
        >
          {isBlock ? (
            <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          )}
          <span>
            {findings[0].rule_id || "Guard"} ({findings.length})
          </span>
        </span>
      ) : (
        <span className="text-[#1D4ED8] font-medium">Modified</span>
      )}

      {hasDelta && (
        <span
          className={`font-mono tabular-nums font-semibold ${
            delta > 0 ? "text-red-700" : "text-emerald-700"
          }`}
        >
          {formatSignedCurrency(delta)}
        </span>
      )}
    </div>
  );
}

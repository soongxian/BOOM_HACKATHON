import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { VALID_UOMS } from "../shared/types.js";
import { formatCurrency, formatSignedCurrency } from "../utils/formatters.js";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const STORAGE_TYPES = [
  { id: "STANDARD", label: "Standard" },
  { id: "ESD_CONTROLLED", label: "ESD" },
  { id: "CLIMATE_CONTROLLED", label: "Climate" },
  { id: "HEAVY_RACK", label: "Heavy Rack" },
];

const FREIGHT_MODES = ["SEA", "TRUCK", "AIR", "EXPRESS"];

const LOGISTICS_PRESETS = {
  SEA: {
    freight_cost_per_shipment: 450,
    shipment_lot_size: 200,
    customs_duty_pct: 0.045,
    insurance_cost_per_unit: 0.15,
  },
  TRUCK: {
    freight_cost_per_shipment: 320,
    shipment_lot_size: 100,
    customs_duty_pct: 0,
    insurance_cost_per_unit: 0.1,
  },
  AIR: {
    freight_cost_per_shipment: 850,
    shipment_lot_size: 100,
    customs_duty_pct: 0.05,
    insurance_cost_per_unit: 0.25,
  },
  EXPRESS: {
    freight_cost_per_shipment: 1200,
    shipment_lot_size: 100,
    customs_duty_pct: 0.05,
    insurance_cost_per_unit: 0.35,
  },
};

const DEFAULT_WAREHOUSE = {
  storage_type: "STANDARD",
  storage_days: 14,
  storage_rate_per_unit_month: 0.4,
  handling_cost_per_unit: 0.25,
  packaging_cost_per_unit: 0.3,
};

const DEFAULT_LOGISTICS = {
  freight_mode: "SEA",
  origin_region: "Shenzhen, CN",
  freight_cost_per_shipment: 450,
  shipment_lot_size: 200,
  customs_duty_pct: 0.045,
  insurance_cost_per_unit: 0.15,
};

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function findPathByRefOrId(root, targetNode, targetPartId) {
  if (!root || typeof root !== "object") return null;

  function dfsRef(cur, path) {
    if (cur === targetNode) return path;
    const children = Array.isArray(cur.children) ? cur.children : [];
    for (let i = 0; i < children.length; i++) {
      const found = dfsRef(children[i], [...path, i]);
      if (found) return found;
    }
    return null;
  }

  if (targetNode) {
    const byRef = dfsRef(root, []);
    if (byRef) return byRef;
  }

  if (!targetPartId) return null;

  function dfsId(cur, path) {
    if (cur.part_id === targetPartId) return path;
    const children = Array.isArray(cur.children) ? cur.children : [];
    for (let i = 0; i < children.length; i++) {
      const found = dfsId(children[i], [...path, i]);
      if (found) return found;
    }
    return null;
  }

  return dfsId(root, []);
}

function getAtPath(root, path) {
  let cur = root;
  for (const idx of path ?? []) {
    if (!cur?.children || !cur.children[idx]) return null;
    cur = cur.children[idx];
  }
  return cur;
}

function collectBuyParts(root) {
  const list = [];
  const visited = new Set();
  function walk(cur, parentEffQty) {
    if (!cur || typeof cur !== "object") return;
    if (cur.part_id && visited.has(cur.part_id) && cur.type === "MAKE") return;
    const effQty =
      cur === root
        ? 1
        : parentEffQty * (cur.qty_per ?? 0) * (1 + (cur.scrap_rate ?? 0));
    if (cur.type === "BUY") {
      list.push({ node: cur, cumulativeEffQty: effQty });
      return;
    }
    if (cur.part_id) visited.add(cur.part_id);
    for (const child of cur.children ?? []) {
      walk(child, effQty);
    }
    if (cur.part_id) visited.delete(cur.part_id);
  }
  walk(root, 1);
  return list;
}

function computeRoutingBreakdown(node) {
  const lotSize = Math.max(1, node?.standard_lot_size ?? 1);
  let directLabor = 0;
  let machine = 0;
  for (const step of node?.routing_steps ?? []) {
    const headcount = step.labor_headcount ?? 1;
    const overheadDec = step.labor_overhead_pct ?? 0;
    const setupLabor =
      ((step.setup_time_min ?? 0) / 60) *
      (step.labor_rate_per_hr ?? 0) *
      headcount /
      lotSize;
    const runLabor =
      ((step.run_time_min ?? 0) / 60) *
      (step.labor_rate_per_hr ?? 0) *
      headcount;
    const stepLabor = (setupLabor + runLabor) * (1 + overheadDec);
    const stepMachine =
      ((step.machine_time_min ?? 0) / 60) * (step.machine_rate_per_hr ?? 0);
    directLabor += stepLabor;
    machine += stepMachine;
  }
  return {
    directLabor: round2(directLabor),
    machine: round2(machine),
    total: round2(directLabor + machine),
  };
}

function computeStepCost(step, lotSize) {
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
    directLabor: round2(directLabor),
    machine: round2(machine),
    total: round2(directLabor + machine),
  };
}

function computeWarehouseUnitCost(wh) {
  if (!wh) return 0;
  const storage =
    ((wh.storage_days ?? 0) / 30) * (wh.storage_rate_per_unit_month ?? 0);
  return round2(
    storage +
      (wh.handling_cost_per_unit ?? 0) +
      (wh.packaging_cost_per_unit ?? 0),
  );
}

function computeLogisticsUnitCost(log, dutyBase) {
  if (!log) return 0;
  const lot = Math.max(1, log.shipment_lot_size ?? 1);
  const freight = (log.freight_cost_per_shipment ?? 0) / lot;
  const duty = (dutyBase ?? 0) * (log.customs_duty_pct ?? 0);
  return round2(freight + duty + (log.insurance_cost_per_unit ?? 0));
}

function parsePositiveNum(raw, fallback = 0) {
  if (raw === "") return 0;
  const val = Number(raw);
  return Number.isFinite(val) ? val : fallback;
}

function matchesEntity(item, nodeKind, partId, opSeq) {
  if (!item) return false;
  const entity = String(item.entity_id ?? item.part_id ?? "");
  const field = String(item.field ?? "").toLowerCase();
  const targetType = String(item.target_type ?? "").toUpperCase();

  if (nodeKind === "WAREHOUSE") {
    return (
      targetType === "WAREHOUSE" ||
      entity.toUpperCase() === "WAREHOUSE" ||
      field.includes("warehouse") ||
      field.includes("storage") ||
      field.includes("handling") ||
      field.includes("packaging")
    );
  }
  if (nodeKind === "LOGISTICS") {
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
  if (nodeKind === "ROUTING_OP") {
    const matchesPart = partId ? entity.includes(partId) : false;
    if (!matchesPart) return false;
    if (opSeq === null || opSeq === undefined) return true;
    const itemOp = item.op_seq;
    if (itemOp !== undefined && itemOp !== null) {
      return Number(itemOp) === Number(opSeq);
    }
    return (
      entity.includes(`Op ${opSeq}`) ||
      field.includes(`op ${opSeq}`.toLowerCase()) ||
      field.includes(`op_${opSeq}`) ||
      !entity.includes("/ Op")
    );
  }
  if (!partId) return false;
  return (
    entity === partId ||
    entity.startsWith(`${partId} `) ||
    entity.includes(`-> ${partId}`)
  );
}

function FieldLabel({ htmlFor, label, hint }) {
  return (
    <label
      htmlFor={htmlFor}
      className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1"
    >
      <span>{label}</span>
      {hint && <span className="text-[13px] text-slate-400 font-normal">{hint}</span>}
    </label>
  );
}

export function NodeInspectorDrawer({
  node,
  baselineNode,
  nodeKind,
  opSeq = null,
  proposed,
  baseline,
  onChangeProposed,
  onClose,
  findings = [],
  suggestions = [],
  onApplySuggestion,
}) {
  const [logisticsTargetId, setLogisticsTargetId] = useState(
    node?.part_id || proposed?.part_id || "",
  );
  const [modeHint, setModeHint] = useState(null);

  useEffect(() => {
    setLogisticsTargetId(node?.part_id || proposed?.part_id || "");
    setModeHint(null);
  }, [node?.part_id, proposed?.part_id, nodeKind, opSeq]);

  const buyParts = useMemo(() => collectBuyParts(proposed), [proposed]);
  const baseBuyParts = useMemo(() => collectBuyParts(baseline), [baseline]);

  const activeLogisticsTarget = useMemo(() => {
    if (nodeKind !== "LOGISTICS") return node;
    if (!logisticsTargetId || logisticsTargetId === proposed?.part_id) {
      return proposed;
    }
    const found = buyParts.find((b) => b.node.part_id === logisticsTargetId);
    return found?.node ?? proposed;
  }, [nodeKind, node, logisticsTargetId, proposed, buyParts]);

  const activeLogisticsBaseline = useMemo(() => {
    if (nodeKind !== "LOGISTICS") return baselineNode;
    if (!logisticsTargetId || logisticsTargetId === baseline?.part_id) {
      return baseline;
    }
    const found = baseBuyParts.find((b) => b.node.part_id === logisticsTargetId);
    return found?.node ?? null;
  }, [nodeKind, baselineNode, logisticsTargetId, baseline, baseBuyParts]);

  const relevantFindings = useMemo(
    () =>
      (findings ?? []).filter((f) =>
        matchesEntity(
          f,
          nodeKind,
          nodeKind === "LOGISTICS"
            ? activeLogisticsTarget?.part_id
            : node?.part_id,
          opSeq,
        ),
      ),
    [findings, nodeKind, node?.part_id, activeLogisticsTarget?.part_id, opSeq],
  );

  const relevantSuggestions = useMemo(
    () =>
      (suggestions ?? []).filter((s) =>
        matchesEntity(
          s,
          nodeKind,
          nodeKind === "LOGISTICS"
            ? activeLogisticsTarget?.part_id
            : node?.part_id,
          opSeq,
        ),
      ),
    [suggestions, nodeKind, node?.part_id, activeLogisticsTarget?.part_id, opSeq],
  );

  if (!node || !proposed) return null;

  function mutateProposed(mutator) {
    const draft = structuredClone(proposed);
    mutator(draft);
    onChangeProposed?.(draft);
  }

  function mutateTargetNode(mutator, targetRef = node, targetId = node?.part_id) {
    mutateProposed((draft) => {
      const path = findPathByRefOrId(proposed, targetRef, targetId);
      const target = path ? getAtPath(draft, path) : draft;
      if (target) mutator(target, draft);
    });
  }

  const kindLabel =
    nodeKind === "BUY_PART"
      ? "Purchased Material"
      : nodeKind === "SUB_ASSEMBLY"
        ? "Sub-Assembly"
        : nodeKind === "ROUTING_OP"
          ? `Final Assembly · Op ${opSeq ?? ""}`
          : nodeKind === "WAREHOUSE"
            ? "Warehouse & Handling"
            : "Logistics & Freight";

  const activeOp =
    nodeKind === "ROUTING_OP"
      ? (node.routing_steps ?? []).find(
          (s) => Number(s.op_seq) === Number(opSeq),
        )
      : null;

  const baselineOp =
    nodeKind === "ROUTING_OP"
      ? (baselineNode?.routing_steps ?? []).find(
          (s) => Number(s.op_seq) === Number(opSeq),
        )
      : null;

  return (
    <aside
      aria-label="Node Inspector"
      className="flex flex-col h-full bg-white text-slate-900"
    >
      <div className="px-4 py-3.5 border-b border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#1D4ED8]">{kindLabel}</div>
          <h3 className="text-sm font-semibold text-slate-900 truncate mt-0.5">
            {nodeKind === "WAREHOUSE"
              ? `${proposed.part_id} · Warehouse`
              : nodeKind === "LOGISTICS"
                ? `${activeLogisticsTarget?.part_id || proposed.part_id} · Logistics`
                : nodeKind === "ROUTING_OP"
                  ? activeOp?.op_name || `Op ${opSeq}`
                  : `${node.part_id} · ${node.part_name}`}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector drawer"
          className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {(relevantFindings.length > 0 || relevantSuggestions.length > 0) && (
          <div className="rounded-md border border-amber-200 bg-amber-50/60 p-3 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              {relevantFindings.some((f) => f.severity === "BLOCK") ? (
                <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
              )}
              <span>AI Fix &amp; Guard Callout</span>
            </div>

            {relevantFindings.map((f, idx) => (
              <div
                key={`${f.rule_id}-${idx}`}
                className="bg-white border border-slate-200 rounded p-2.5 space-y-1 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-slate-900">
                    {f.rule_id}
                  </span>
                  <span
                    className={`font-medium ${
                      f.severity === "BLOCK" ? "text-red-700" : "text-amber-700"
                    }`}
                  >
                    {f.severity}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{f.message}</p>
                {f.suggested_fix && (
                  <p className="text-slate-500 leading-relaxed">
                    Fix: {f.suggested_fix}
                  </p>
                )}
              </div>
            ))}

            {relevantSuggestions.map((item, idx) => {
              const curVal = item.current_value ?? item.current;
              const sugVal = item.suggested_value ?? item.suggested;
              return (
                <div
                  key={`sug-${idx}`}
                  className="bg-white border border-blue-200 rounded p-2.5 space-y-2 text-xs"
                >
                  <div className="flex items-center gap-1.5 font-medium text-slate-900">
                    <Sparkles className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span>{item.field || item.label || "Suggested Correction"}</span>
                  </div>
                  {(curVal !== undefined || sugVal !== undefined) && (
                    <div className="font-mono tabular-nums text-[13px] bg-[#F8FAFC] border border-slate-200 rounded px-2 py-1 text-slate-800">
                      {String(curVal ?? "—")} {"\u2192"} {String(sugVal ?? "—")}
                    </div>
                  )}
                  {(item.reason || item.message) && (
                    <p className="text-slate-600 leading-relaxed">
                      {item.reason || item.message}
                    </p>
                  )}
                  {onApplySuggestion && (
                    <button
                      type="button"
                      onClick={() => onApplySuggestion(item)}
                      className="w-full h-8 px-3 text-xs font-semibold text-white bg-[#1D4ED8] rounded hover:bg-blue-800 transition-colors cursor-pointer"
                    >
                      Apply Suggested Value
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {nodeKind === "BUY_PART" && (
          <BuyPartEditor
            node={node}
            baselineNode={baselineNode}
            onUpdate={(patch) =>
              mutateTargetNode((target) => Object.assign(target, patch))
            }
            onResetPart={() => {
              if (!baselineNode) return;
              mutateTargetNode((target) => {
                target.unit_price = baselineNode.unit_price ?? 0;
                target.qty_per = baselineNode.qty_per ?? 1;
                target.scrap_rate = baselineNode.scrap_rate ?? 0;
                target.uom = baselineNode.uom ?? "PCS";
                target.material_spec = baselineNode.material_spec ?? "";
                target.revision = baselineNode.revision ?? target.revision;
              });
            }}
          />
        )}

        {nodeKind === "SUB_ASSEMBLY" && (
          <SubAssemblyEditor
            node={node}
            baselineNode={baselineNode}
            onUpdateNode={(mutator) => mutateTargetNode(mutator)}
          />
        )}

        {nodeKind === "ROUTING_OP" && (
          <RoutingOpEditor
            node={node}
            op={activeOp}
            baselineNode={baselineNode}
            baselineOp={baselineOp}
            opSeq={opSeq}
            onUpdateNode={(mutator) => mutateTargetNode(mutator)}
            onRemoveOp={() => {
              mutateTargetNode((target) => {
                target.routing_steps = (target.routing_steps ?? []).filter(
                  (s) => Number(s.op_seq) !== Number(opSeq),
                );
              });
              onClose?.();
            }}
          />
        )}

        {nodeKind === "WAREHOUSE" && (
          <WarehouseEditor
            warehouse={proposed.warehouse}
            baselineWarehouse={baseline?.warehouse}
            onUpdateWarehouse={(patch) => {
              mutateProposed((draft) => {
                draft.warehouse = {
                  ...DEFAULT_WAREHOUSE,
                  ...(draft.warehouse ?? {}),
                  ...patch,
                };
              });
            }}
          />
        )}

        {nodeKind === "LOGISTICS" && (
          <LogisticsEditor
            proposed={proposed}
            buyParts={buyParts}
            targetId={logisticsTargetId || proposed.part_id}
            onChangeTargetId={(id) => {
              setLogisticsTargetId(id);
              setModeHint(null);
            }}
            targetNode={activeLogisticsTarget}
            baselineTargetNode={activeLogisticsBaseline}
            modeHint={modeHint}
            onSetModeHint={setModeHint}
            onUpdateLogistics={(patch) => {
              const targetId = logisticsTargetId || proposed.part_id;
              if (targetId === proposed.part_id) {
                mutateProposed((draft) => {
                  draft.logistics = {
                    ...DEFAULT_LOGISTICS,
                    ...(draft.logistics ?? {}),
                    ...patch,
                  };
                });
              } else {
                const match = buyParts.find((b) => b.node.part_id === targetId);
                mutateTargetNode(
                  (target) => {
                    target.logistics = {
                      ...DEFAULT_LOGISTICS,
                      ...(target.logistics ?? {}),
                      ...patch,
                    };
                  },
                  match?.node ?? null,
                  targetId,
                );
              }
            }}
          />
        )}
      </div>
    </aside>
  );
}

function BuyPartEditor({ node, baselineNode, onUpdate, onResetPart }) {
  const effQty = (node.qty_per ?? 0) * (1 + (node.scrap_rate ?? 0));
  const unitCost = effQty * (node.unit_price ?? 0);
  const baseEffQty = baselineNode
    ? (baselineNode.qty_per ?? 0) * (1 + (baselineNode.scrap_rate ?? 0))
    : null;
  const baseCost =
    baseEffQty !== null ? baseEffQty * (baselineNode.unit_price ?? 0) : null;
  const delta = baseCost !== null ? unitCost - baseCost : 0;

  const uomOptions = VALID_UOMS.includes(node.uom)
    ? VALID_UOMS
    : [node.uom, ...VALID_UOMS].filter(Boolean);

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-md border border-slate-200 bg-[#F8FAFC] space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Live Material Cost Formula</span>
          {baseCost !== null && (
            <span
              className={`font-mono tabular-nums font-semibold ${
                delta > 0.005
                  ? "text-red-700"
                  : delta < -0.005
                    ? "text-emerald-700"
                    : "text-slate-500"
              }`}
            >
              {formatSignedCurrency(delta)}/u
            </span>
          )}
        </div>
        <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
          Eff. Qty {effQty.toFixed(3)} {"\u00D7"}{" "}
          {formatCurrency(node.unit_price ?? 0)} = {formatCurrency(unitCost)}/u
        </div>
        {baseCost !== null && (
          <div className="font-mono tabular-nums text-[13px] text-slate-500">
            Baseline: {baseEffQty.toFixed(3)} {"\u00D7"}{" "}
            {formatCurrency(baselineNode.unit_price ?? 0)} ={" "}
            {formatCurrency(baseCost)}/u
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel htmlFor="buy-unit-price" label="Unit Price ($)" />
          <input
            id="buy-unit-price"
            type="number"
            min={0}
            step={0.01}
            value={node.unit_price ?? 0}
            onChange={(e) =>
              onUpdate({ unit_price: Math.max(0, parsePositiveNum(e.target.value)) })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="buy-qty-per" label="Qty Per" />
          <input
            id="buy-qty-per"
            type="number"
            min={0}
            step={0.1}
            value={node.qty_per ?? 0}
            onChange={(e) =>
              onUpdate({ qty_per: parsePositiveNum(e.target.value) })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel htmlFor="buy-scrap-pct" label="Scrap Rate (%)" hint="0–49%" />
          <input
            id="buy-scrap-pct"
            type="number"
            min={0}
            max={49}
            step={0.5}
            value={Number(((node.scrap_rate ?? 0) * 100).toFixed(2))}
            onChange={(e) => {
              const pct = Math.min(49, Math.max(0, parsePositiveNum(e.target.value)));
              onUpdate({ scrap_rate: Math.round(pct * 100) / 10000 });
            }}
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="buy-uom" label="UOM" />
          <Select value={node.uom || "PCS"} onValueChange={(value) => onUpdate({ uom: value })}>
            <SelectTrigger id="buy-uom" className="w-full font-mono text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>
              {uomOptions.map((u) => (
                <SelectItem key={u} value={u}>
                  {u}{!VALID_UOMS.includes(u) ? " (Invalid)" : ""}
                </SelectItem>
              ))}
            </SelectGroup></SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="buy-material-spec" label="Material Spec" />
        <input
          id="buy-material-spec"
          type="text"
          value={node.material_spec ?? ""}
          onChange={(e) => onUpdate({ material_spec: e.target.value })}
          placeholder="e.g. Automotive AEC-Q100 -40C to 125C"
          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
        />
      </div>

      {baselineNode && (
        <button
          type="button"
          onClick={onResetPart}
          className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Part</span>
        </button>
      )}
    </div>
  );
}

function SubAssemblyEditor({ node, baselineNode, onUpdateNode }) {
  const breakdown = computeRoutingBreakdown(node);
  const baseBreakdown = baselineNode ? computeRoutingBreakdown(baselineNode) : null;
  const steps = node.routing_steps ?? [];

  function updateStep(index, patch) {
    onUpdateNode((target) => {
      const next = [...(target.routing_steps ?? [])];
      if (!next[index]) return;
      next[index] = { ...next[index], ...patch };
      target.routing_steps = next;
    });
  }

  function addStep() {
    onUpdateNode((target) => {
      const existing = target.routing_steps ?? [];
      const maxSeq = existing.reduce(
        (m, s) => Math.max(m, Number(s.op_seq) || 0),
        0,
      );
      target.routing_steps = [
        ...existing,
        {
          op_seq: maxSeq + 10,
          op_name: "Sub-Assembly Operation",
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
    });
  }

  function removeStep(index) {
    onUpdateNode((target) => {
      target.routing_steps = (target.routing_steps ?? []).filter(
        (_, i) => i !== index,
      );
    });
  }

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-md border border-slate-200 bg-[#F8FAFC] space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Direct Labor vs Machine / Unit</span>
          {baseBreakdown && (
            <span
              className={`font-mono tabular-nums font-semibold ${
                breakdown.total - baseBreakdown.total > 0.005
                  ? "text-red-700"
                  : breakdown.total - baseBreakdown.total < -0.005
                    ? "text-emerald-700"
                    : "text-slate-500"
              }`}
            >
              {formatSignedCurrency(breakdown.total - baseBreakdown.total)}/u
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1 font-mono tabular-nums text-xs">
          <div>
            <div className="text-[13px] text-slate-500 font-sans">Labor</div>
            <div className="font-semibold text-slate-900">
              {formatCurrency(breakdown.directLabor)}
            </div>
          </div>
          <div>
            <div className="text-[13px] text-slate-500 font-sans">Machine</div>
            <div className="font-semibold text-slate-900">
              {formatCurrency(breakdown.machine)}
            </div>
          </div>
          <div>
            <div className="text-[13px] text-slate-500 font-sans">Total</div>
            <div className="font-semibold text-[#1D4ED8]">
              {formatCurrency(breakdown.total)}
            </div>
          </div>
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="sa-lot-size" label="Standard Lot Size (units)" />
        <input
          id="sa-lot-size"
          type="number"
          min={1}
          step={1}
          value={node.standard_lot_size ?? 100}
          onChange={(e) =>
            onUpdateNode((target) => {
              target.standard_lot_size = Math.max(
                1,
                Math.round(parsePositiveNum(e.target.value, 1)),
              );
            })
          }
          className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800">
            Routing Operations ({steps.length})
          </span>
          <button
            type="button"
            onClick={addStep}
            className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-[#1D4ED8] bg-blue-50/70 border border-blue-200 rounded hover:bg-blue-100/70 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Operation</span>
          </button>
        </div>

        {steps.length === 0 ? (
          <div className="p-3 rounded-md border border-red-200 bg-red-50/60 text-xs text-red-700">
            No routing operations defined on this sub-assembly. Add an operation to satisfy R4.
          </div>
        ) : (
          steps.map((step, idx) => {
            const stepCost = computeStepCost(step, node.standard_lot_size);
            return (
              <div
                key={`sa-op-${step.op_seq}-${idx}`}
                className="p-3 rounded-md border border-slate-200 bg-white space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      Op {step.op_seq}
                    </span>
                    <span className="mx-1.5 text-slate-300">{"\u00B7"}</span>
                    <span className="font-mono tabular-nums text-xs text-[#1D4ED8] font-medium">
                      {formatCurrency(stepCost.total)}/u
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeStep(idx)}
                    aria-label={`Remove Op ${step.op_seq}`}
                    className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  aria-label={`Op ${step.op_seq} name`}
                  value={step.op_name ?? ""}
                  onChange={(e) => updateStep(idx, { op_name: e.target.value })}
                  className="w-full h-8 px-2 text-xs bg-[#F8FAFC] border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[13px] text-slate-500 mb-0.5">
                      Setup (min)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={step.setup_time_min ?? 0}
                      onChange={(e) =>
                        updateStep(idx, {
                          setup_time_min: Math.max(0, parsePositiveNum(e.target.value)),
                        })
                      }
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <span className="block text-[13px] text-slate-500 mb-0.5">
                      Run Labor (min)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={step.run_time_min ?? 0}
                      onChange={(e) =>
                        updateStep(idx, {
                          run_time_min: Math.max(0, parsePositiveNum(e.target.value)),
                        })
                      }
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <span className="block text-[13px] text-slate-500 mb-0.5">
                      Labor ($/hr)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={step.labor_rate_per_hr ?? 0}
                      onChange={(e) =>
                        updateStep(idx, {
                          labor_rate_per_hr: Math.max(
                            0,
                            parsePositiveNum(e.target.value),
                          ),
                        })
                      }
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <span className="block text-[13px] text-slate-500 mb-0.5">
                      Headcount
                    </span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={step.labor_headcount ?? 1}
                      onChange={(e) =>
                        updateStep(idx, {
                          labor_headcount: Math.max(
                            1,
                            Math.round(parsePositiveNum(e.target.value, 1)),
                          ),
                        })
                      }
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <span className="block text-[13px] text-slate-500 mb-0.5">
                      Labor Overhead (%)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={Number(((step.labor_overhead_pct ?? 0) * 100).toFixed(2))}
                      onChange={(e) =>
                        updateStep(idx, {
                          labor_overhead_pct:
                            Math.max(0, parsePositiveNum(e.target.value)) / 100,
                        })
                      }
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <span className="block text-[13px] text-slate-500 mb-0.5">
                      Machine (min)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={step.machine_time_min ?? 0}
                      onChange={(e) =>
                        updateStep(idx, {
                          machine_time_min: Math.max(
                            0,
                            parsePositiveNum(e.target.value),
                          ),
                        })
                      }
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[13px] text-slate-500 mb-0.5">
                      Machine Rate ($/hr)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={step.machine_rate_per_hr ?? 0}
                      onChange={(e) =>
                        updateStep(idx, {
                          machine_rate_per_hr: Math.max(
                            0,
                            parsePositiveNum(e.target.value),
                          ),
                        })
                      }
                      className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function RoutingOpEditor({
  node,
  op,
  baselineNode,
  baselineOp,
  opSeq,
  onUpdateNode,
  onRemoveOp,
}) {
  if (!op) {
    return (
      <div className="p-3 rounded-md border border-slate-200 bg-[#F8FAFC] text-xs text-slate-600">
        Operation Op {opSeq} was not found on {node.part_id}.
      </div>
    );
  }

  const cost = computeStepCost(op, node.standard_lot_size);
  const baseCost = baselineOp
    ? computeStepCost(baselineOp, baselineNode?.standard_lot_size)
    : null;

  function updateField(patch) {
    onUpdateNode((target) => {
      target.routing_steps = (target.routing_steps ?? []).map((s) =>
        Number(s.op_seq) === Number(opSeq) ? { ...s, ...patch } : s,
      );
    });
  }

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-md border border-slate-200 bg-[#F8FAFC] space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Operation Unit Cost</span>
          {baseCost && (
            <span
              className={`font-mono tabular-nums font-semibold ${
                cost.total - baseCost.total > 0.005
                  ? "text-red-700"
                  : cost.total - baseCost.total < -0.005
                    ? "text-emerald-700"
                    : "text-slate-500"
              }`}
            >
              {formatSignedCurrency(cost.total - baseCost.total)}/u
            </span>
          )}
        </div>
        <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
          Labor {formatCurrency(cost.directLabor)} + Machine{" "}
          {formatCurrency(cost.machine)} ={" "}
          <span className="text-[#1D4ED8]">{formatCurrency(cost.total)}/u</span>
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="op-name" label="Operation Name" />
        <input
          id="op-name"
          type="text"
          value={op.op_name ?? ""}
          onChange={(e) => updateField({ op_name: e.target.value })}
          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel htmlFor="op-wc" label="Work Center" />
          <input
            id="op-wc"
            type="text"
            value={op.work_center ?? ""}
            onChange={(e) => updateField({ work_center: e.target.value })}
            className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="op-root-lot" label="Root Lot Size" />
          <input
            id="op-root-lot"
            type="number"
            min={1}
            step={1}
            value={node.standard_lot_size ?? 100}
            onChange={(e) =>
              onUpdateNode((target) => {
                target.standard_lot_size = Math.max(
                  1,
                  Math.round(parsePositiveNum(e.target.value, 1)),
                );
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel htmlFor="op-setup" label="Setup Time (min)" />
          <input
            id="op-setup"
            type="number"
            min={0}
            step={1}
            value={op.setup_time_min ?? 0}
            onChange={(e) =>
              updateField({
                setup_time_min: Math.max(0, parsePositiveNum(e.target.value)),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="op-run" label="Run Labor (min)" />
          <input
            id="op-run"
            type="number"
            min={0}
            step={0.1}
            value={op.run_time_min ?? 0}
            onChange={(e) =>
              updateField({
                run_time_min: Math.max(0, parsePositiveNum(e.target.value)),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="op-labor-rate" label="Labor Rate ($/hr)" />
          <input
            id="op-labor-rate"
            type="number"
            min={0}
            step={0.5}
            value={op.labor_rate_per_hr ?? 0}
            onChange={(e) =>
              updateField({
                labor_rate_per_hr: Math.max(0, parsePositiveNum(e.target.value)),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="op-headcount" label="Labor Headcount" />
          <input
            id="op-headcount"
            type="number"
            min={1}
            step={1}
            value={op.labor_headcount ?? 1}
            onChange={(e) =>
              updateField({
                labor_headcount: Math.max(
                  1,
                  Math.round(parsePositiveNum(e.target.value, 1)),
                ),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="op-overhead" label="Labor Overhead (%)" />
          <input
            id="op-overhead"
            type="number"
            min={0}
            step={1}
            value={Number(((op.labor_overhead_pct ?? 0) * 100).toFixed(2))}
            onChange={(e) =>
              updateField({
                labor_overhead_pct:
                  Math.max(0, parsePositiveNum(e.target.value)) / 100,
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="op-mach-min" label="Machine Time (min)" />
          <input
            id="op-mach-min"
            type="number"
            min={0}
            step={0.1}
            value={op.machine_time_min ?? 0}
            onChange={(e) =>
              updateField({
                machine_time_min: Math.max(0, parsePositiveNum(e.target.value)),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div className="col-span-2">
          <FieldLabel htmlFor="op-mach-rate" label="Machine Rate ($/hr)" />
          <input
            id="op-mach-rate"
            type="number"
            min={0}
            step={1}
            value={op.machine_rate_per_hr ?? 0}
            onChange={(e) =>
              updateField({
                machine_rate_per_hr: Math.max(0, parsePositiveNum(e.target.value)),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={onRemoveOp}
        className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Remove Operation</span>
      </button>
    </div>
  );
}

function WarehouseEditor({ warehouse, baselineWarehouse, onUpdateWarehouse }) {
  const wh = warehouse ?? {
    storage_type: "STANDARD",
    storage_days: 0,
    storage_rate_per_unit_month: 0,
    handling_cost_per_unit: 0,
    packaging_cost_per_unit: 0,
  };
  const totalUnit = computeWarehouseUnitCost(wh);
  const baseUnit = computeWarehouseUnitCost(baselineWarehouse);
  const delta = totalUnit - baseUnit;

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-md border border-slate-200 bg-[#F8FAFC] space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Live Warehouse Unit Cost</span>
          {baselineWarehouse && (
            <span
              className={`font-mono tabular-nums font-semibold ${
                delta > 0.005
                  ? "text-red-700"
                  : delta < -0.005
                    ? "text-emerald-700"
                    : "text-slate-500"
              }`}
            >
              {formatSignedCurrency(delta)}/u
            </span>
          )}
        </div>
        <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
          ({wh.storage_days ?? 0}d / 30 {"\u00D7"}{" "}
          {formatCurrency(wh.storage_rate_per_unit_month ?? 0)}) +{" "}
          {formatCurrency(wh.handling_cost_per_unit ?? 0)} +{" "}
          {formatCurrency(wh.packaging_cost_per_unit ?? 0)} ={" "}
          <span className="text-[#1D4ED8]">{formatCurrency(totalUnit)}/u</span>
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-slate-700 mb-1.5">
          Storage Class
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {STORAGE_TYPES.map((st) => {
            const active = (wh.storage_type || "STANDARD") === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onUpdateWarehouse({ storage_type: st.id })}
                className={`py-1.5 px-2.5 text-xs rounded-md border transition-colors cursor-pointer ${
                  active
                    ? "bg-blue-50/70 text-[#1D4ED8] font-semibold border-[#1D4ED8]"
                    : "bg-white text-slate-600 font-medium border-slate-200 hover:bg-slate-50"
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
          <label htmlFor="wh-days">Storage Dwell (days)</label>
          <span className="font-mono tabular-nums text-[#1D4ED8] font-semibold">
            {wh.storage_days ?? 0}d
          </span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={90}
            step={1}
            value={Math.min(90, Math.max(0, wh.storage_days ?? 0))}
            onChange={(e) =>
              onUpdateWarehouse({ storage_days: Number(e.target.value) })
            }
            className="flex-1 accent-[#1D4ED8] cursor-pointer"
          />
          <input
            id="wh-days"
            type="number"
            min={0}
            max={90}
            step={1}
            value={wh.storage_days ?? 0}
            onChange={(e) =>
              onUpdateWarehouse({
                storage_days: Math.min(
                  90,
                  Math.max(0, Math.round(parsePositiveNum(e.target.value))),
                ),
              })
            }
            className="w-16 h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <FieldLabel
            htmlFor="wh-rate"
            label="Storage Rate ($ / unit / month)"
          />
          <input
            id="wh-rate"
            type="number"
            min={0}
            step={0.05}
            value={wh.storage_rate_per_unit_month ?? 0}
            onChange={(e) =>
              onUpdateWarehouse({
                storage_rate_per_unit_month: Math.max(
                  0,
                  parsePositiveNum(e.target.value),
                ),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel htmlFor="wh-handling" label="Handling ($/u)" />
            <input
              id="wh-handling"
              type="number"
              min={0}
              step={0.05}
              value={wh.handling_cost_per_unit ?? 0}
              onChange={(e) =>
                onUpdateWarehouse({
                  handling_cost_per_unit: Math.max(
                    0,
                    parsePositiveNum(e.target.value),
                  ),
                })
              }
              className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <FieldLabel htmlFor="wh-packaging" label="Packaging ($/u)" />
            <input
              id="wh-packaging"
              type="number"
              min={0}
              step={0.05}
              value={wh.packaging_cost_per_unit ?? 0}
              onChange={(e) =>
                onUpdateWarehouse({
                  packaging_cost_per_unit: Math.max(
                    0,
                    parsePositiveNum(e.target.value),
                  ),
                })
              }
              className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function LogisticsEditor({
  proposed,
  buyParts,
  targetId,
  onChangeTargetId,
  targetNode,
  baselineTargetNode,
  modeHint,
  onSetModeHint,
  onUpdateLogistics,
}) {
  const isRoot = targetId === proposed.part_id;
  const log = targetNode?.logistics ?? {
    freight_mode: "SEA",
    origin_region: "",
    freight_cost_per_shipment: 0,
    shipment_lot_size: 100,
    customs_duty_pct: 0,
    insurance_cost_per_unit: 0,
  };

  const propBuyEntry = buyParts.find((b) => b.node.part_id === targetId);
  const dutyBase = isRoot
    ? 0
    : (targetNode?.unit_price ?? 0) * (propBuyEntry?.cumulativeEffQty ?? 1);

  const unitDutyBase = isRoot ? 0 : (targetNode?.unit_price ?? 0);
  const baseUnitDutyBase = isRoot ? 0 : (baselineTargetNode?.unit_price ?? 0);
  const effMult = isRoot ? 1 : (propBuyEntry?.cumulativeEffQty ?? 1);
  const baseEffMult = isRoot
    ? 1
    : (baselineTargetNode?.qty_per ?? 1) *
      (1 + (baselineTargetNode?.scrap_rate ?? 0));

  const totalLog = round2(
    computeLogisticsUnitCost(log, unitDutyBase) * effMult,
  );
  const baseLog = round2(
    computeLogisticsUnitCost(baselineTargetNode?.logistics, baseUnitDutyBase) *
      baseEffMult,
  );
  const delta = round2(totalLog - baseLog);

  const partLevelLogistics = buyParts.filter((b) => Boolean(b.node.logistics));

  return (
    <div className="space-y-4">
      {(partLevelLogistics.length > 0 || buyParts.length > 0) && (
        <div>
          <FieldLabel htmlFor="log-scope" label="Logistics Cost Scope" />
          <Select value={targetId} onValueChange={onChangeTargetId}>
            <SelectTrigger id="log-scope" className="w-full font-mono text-xs"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>
              <SelectItem value={proposed.part_id}>
                {proposed.part_id} · Root FG Logistics{proposed.logistics ? " (Active)" : ""}
              </SelectItem>
              {buyParts.map((b) => (
                <SelectItem key={b.node.part_id} value={b.node.part_id}>
                  {b.node.part_id} · {b.node.part_name}{b.node.logistics ? " (Part Surcharge)" : ""}
                </SelectItem>
              ))}
            </SelectGroup></SelectContent>
          </Select>
        </div>
      )}

      <div className="p-3 rounded-md border border-slate-200 bg-[#F8FAFC] space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500">Live Logistics Unit Cost</span>
          {baselineTargetNode?.logistics && (
            <span
              className={`font-mono tabular-nums font-semibold ${
                delta > 0.005
                  ? "text-red-700"
                  : delta < -0.005
                    ? "text-emerald-700"
                    : "text-slate-500"
              }`}
            >
              {formatSignedCurrency(delta)}/u
            </span>
          )}
        </div>
        <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
          ({formatCurrency(log.freight_cost_per_shipment ?? 0)} /{" "}
          {Math.max(1, log.shipment_lot_size ?? 1)}u) + (
          {((log.customs_duty_pct ?? 0) * 100).toFixed(1)}% {"\u00D7"}{" "}
          {formatCurrency(dutyBase)}) +{" "}
          {formatCurrency(log.insurance_cost_per_unit ?? 0)} ={" "}
          <span className="text-[#1D4ED8]">{formatCurrency(totalLog)}/u</span>
        </div>
      </div>

      <div>
        <div className="text-xs font-medium text-slate-700 mb-1.5">
          Freight Mode
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {FREIGHT_MODES.map((mode) => {
            const active = (log.freight_mode || "SEA") === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  onUpdateLogistics({ freight_mode: mode });
                  onSetModeHint(mode);
                }}
                className={`py-1.5 px-2 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                  active
                    ? "bg-blue-50/70 text-[#1D4ED8] font-semibold border-[#1D4ED8]"
                    : "bg-white text-slate-600 font-medium border-slate-200 hover:bg-slate-50"
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>
        {modeHint && LOGISTICS_PRESETS[modeHint] && (
          <div className="mt-2 px-2.5 py-2 rounded border border-blue-200 bg-blue-50/50 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-700 font-mono tabular-nums text-[13px]">
              {modeHint} benchmark:{" "}
              {formatCurrency(
                LOGISTICS_PRESETS[modeHint].freight_cost_per_shipment,
              )}
              /{LOGISTICS_PRESETS[modeHint].shipment_lot_size}u
            </span>
            <button
              type="button"
              onClick={() => {
                onUpdateLogistics({
                  freight_mode: modeHint,
                  ...LOGISTICS_PRESETS[modeHint],
                });
                onSetModeHint(null);
              }}
              className="text-[13px] font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
            >
              Apply Preset
            </button>
          </div>
        )}
      </div>

      <div>
        <FieldLabel htmlFor="log-origin" label="Origin Region" />
        <input
          id="log-origin"
          type="text"
          value={log.origin_region ?? ""}
          onChange={(e) => onUpdateLogistics({ origin_region: e.target.value })}
          placeholder="e.g. Shenzhen, CN"
          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel
            htmlFor="log-freight"
            label="Freight / Shipment ($)"
          />
          <input
            id="log-freight"
            type="number"
            min={0}
            step={10}
            value={log.freight_cost_per_shipment ?? 0}
            onChange={(e) =>
              onUpdateLogistics({
                freight_cost_per_shipment: Math.max(
                  0,
                  parsePositiveNum(e.target.value),
                ),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="log-lot" label="Shipment Lot Size" />
          <input
            id="log-lot"
            type="number"
            min={1}
            step={1}
            value={log.shipment_lot_size ?? 100}
            onChange={(e) =>
              onUpdateLogistics({
                shipment_lot_size: Math.max(
                  1,
                  Math.round(parsePositiveNum(e.target.value, 1)),
                ),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="log-duty" label="Customs Duty (%)" />
          <input
            id="log-duty"
            type="number"
            min={0}
            step={0.5}
            value={Number(((log.customs_duty_pct ?? 0) * 100).toFixed(2))}
            onChange={(e) =>
              onUpdateLogistics({
                customs_duty_pct:
                  Math.max(0, parsePositiveNum(e.target.value)) / 100,
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
        <div>
          <FieldLabel htmlFor="log-ins" label="Insurance ($/u)" />
          <input
            id="log-ins"
            type="number"
            min={0}
            step={0.05}
            value={log.insurance_cost_per_unit ?? 0}
            onChange={(e) =>
              onUpdateLogistics({
                insurance_cost_per_unit: Math.max(
                  0,
                  parsePositiveNum(e.target.value),
                ),
              })
            }
            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>
    </div>
  );
}

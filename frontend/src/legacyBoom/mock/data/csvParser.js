import { FG100_BASELINE } from "./scenarios.js";
function parseUploadedPayload(filename, content) {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error("Uploaded file is empty.");
  }
  const lowerName = filename.toLowerCase();
  if (lowerName.endsWith(".json") || trimmed.startsWith("{")) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error("Invalid JSON syntax. Please check braces, quotes, and commas.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("JSON root must be an object containing a BOM submission or root BomNode.");
    }
    const obj = parsed;
    if (obj.proposed && typeof obj.proposed === "object") {
      const proposed2 = obj.proposed;
      const baseline = obj.baseline && typeof obj.baseline === "object" ? obj.baseline : structuredClone(proposed2);
      return {
        title: typeof obj.title === "string" && obj.title.trim() ? obj.title.trim() : `${proposed2.part_id || "Custom BOM"} (${filename})`,
        submitted_by: typeof obj.submitted_by === "string" && obj.submitted_by.trim() ? obj.submitted_by.trim() : "Uploaded File",
        department: typeof obj.department === "string" && obj.department.trim() ? obj.department.trim() : "Engineering Upload",
        change_notes: typeof obj.change_notes === "string" && obj.change_notes.trim() ? obj.change_notes.trim() : `Imported JSON payload from ${filename}.`,
        baseline,
        proposed: proposed2
      };
    }
    if (typeof obj.part_id === "string" || typeof obj.type === "string") {
      const proposed2 = obj;
      const matchesFg1002 = proposed2.part_id === FG100_BASELINE.part_id;
      return {
        title: `${proposed2.part_id || "Uploaded Assembly"} (${filename})`,
        submitted_by: "Uploaded File",
        department: "Engineering Upload",
        change_notes: `Imported BOM JSON tree from ${filename}.`,
        baseline: matchesFg1002 ? structuredClone(FG100_BASELINE) : structuredClone(proposed2),
        proposed: proposed2
      };
    }
    throw new Error(
      "JSON object must either contain { baseline, proposed } or represent a root BomNode with part_id and type."
    );
  }
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error("CSV file must include a header row and at least one BOM row.");
  }
  const headers = splitCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (name) => headers.indexOf(name);
  if (idx("part_id") === -1 || idx("record_type") === -1) {
    throw new Error(
      "CSV header must include at least: record_type (BOM or ROUTING), parent_id, part_id, part_name, revision, type, uom, qty_per, scrap_rate, unit_price."
    );
  }
  const nodeMap = /* @__PURE__ */ new Map();
  const parentLinks = [];
  const routingMap = /* @__PURE__ */ new Map();
  let rootId = null;
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const get = (col) => {
      const colIdx = idx(col);
      return colIdx >= 0 && colIdx < cols.length ? cols[colIdx].trim() : "";
    };
    const num = (col, fallback = 0) => {
      const raw = get(col);
      if (raw === "") return fallback;
      const val = Number(raw);
      return Number.isNaN(val) ? fallback : val;
    };
    const recordType = get("record_type").toUpperCase();
    const partId = get("part_id");
    if (recordType === "BOM") {
      const parentId = get("parent_id");
      const itemType = get("type").toUpperCase();
      const node = {
        part_id: partId,
        part_name: get("part_name") || partId,
        revision: get("revision") || "Rev A",
        type: itemType,
        uom: get("uom"),
        qty_per: num("qty_per", 0),
        scrap_rate: num("scrap_rate", 0),
        unit_price: itemType === "BUY" ? num("unit_price", 0) : void 0,
        standard_lot_size: itemType === "MAKE" ? num("lot_size", 100) : void 0,
        material_spec: get("material_spec") || void 0,
        children: [],
        routing_steps: []
      };
      nodeMap.set(partId, node);
      if (!parentId || parentId.toUpperCase() === "ROOT") {
        rootId = partId;
      } else {
        parentLinks.push({ parentId, childId: partId });
      }
    } else if (recordType === "ROUTING") {
      const step = {
        op_seq: num("op_seq", 10),
        op_name: get("op_name") || "Operation",
        work_center: get("work_center") || "WC-GEN-01",
        setup_time_min: num("setup_min", 0),
        run_time_min: num("run_min", 0),
        machine_time_min: num("machine_min", 0),
        labor_rate_per_hr: num("labor_rate", 30),
        machine_rate_per_hr: num("machine_rate", 0)
      };
      const existing = routingMap.get(partId) ?? [];
      existing.push(step);
      routingMap.set(partId, existing);
    }
  }
  for (const { parentId, childId } of parentLinks) {
    const parent = nodeMap.get(parentId);
    const child = nodeMap.get(childId);
    if (parent && child) {
      parent.children = parent.children ?? [];
      parent.children.push(child);
    }
  }
  for (const [partId, steps] of routingMap.entries()) {
    const node = nodeMap.get(partId);
    if (node) {
      node.routing_steps = steps;
    }
  }
  if (!rootId || !nodeMap.has(rootId)) {
    throw new Error("Could not identify a ROOT BOM row (set parent_id to ROOT or empty for the top-level FG).");
  }
  const proposed = nodeMap.get(rootId);
  const matchesFg100 = proposed.part_id === FG100_BASELINE.part_id;
  return {
    title: `${proposed.part_id} ${proposed.part_name} (${filename})`,
    submitted_by: "CSV Upload",
    department: "Engineering Upload",
    change_notes: `Imported CSV BOM & Routing sheet from ${filename}.`,
    baseline: matchesFg100 ? structuredClone(FG100_BASELINE) : structuredClone(proposed),
    proposed
  };
}
function splitCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}
export {
  parseUploadedPayload
};

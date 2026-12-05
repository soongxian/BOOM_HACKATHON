import { FG100_PROPOSED_REV_B } from "../../mock/data/scenarios.js";
function formatCurrency(value) {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return value < 0 ? `-$${formatted}` : `$${formatted}`;
}
function formatSignedCurrency(value) {
  if (Math.abs(value) < 5e-3) return "$0.00";
  const sign = value > 0 ? "+" : "-";
  const formatted = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${sign}$${formatted}`;
}
function formatSignedPct(value) {
  if (Math.abs(value) < 5e-3) return "0.00%";
  const sign = value > 0 ? "+" : "-";
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}
function formatTimestamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
}
function exportAuditLogToCsv(entries) {
  const headers = [
    "audit_id",
    "timestamp",
    "submission_id",
    "fg_part_id",
    "fg_name",
    "revision_transition",
    "decision",
    "actor",
    "department",
    "old_cost",
    "new_cost",
    "delta_dollars",
    "delta_pct",
    "guard_flags_count",
    "comment"
  ];
  const escapeCsv = (val) => {
    const str = val === null || val === void 0 ? "" : String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = [
    headers.join(","),
    ...entries.map(
      (e) => [
        e.audit_id,
        e.timestamp,
        e.submission_id,
        e.fg_part_id,
        e.fg_name,
        e.revision_transition,
        e.decision,
        e.actor,
        e.department,
        e.old_cost ?? "",
        e.new_cost ?? "",
        e.delta_dollars ?? "",
        e.delta_pct ?? "",
        e.guard_flags_count,
        e.comment
      ].map(escapeCsv).join(",")
    )
  ];
  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bom-audit-log-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
function downloadSampleCsvTemplate() {
  const csv = [
    "record_type,parent_id,part_id,part_name,revision,type,uom,qty_per,scrap_rate,unit_price,lot_size,op_seq,op_name,work_center,setup_min,run_min,machine_min,labor_rate,machine_rate,material_spec",
    'BOM,ROOT,FG-100,Industrial Sensor Module,Rev C,MAKE,PCS,1,0,,100,,,,,,,,,"IP67 Die-Cast Industrial Grade"',
    'BOM,FG-100,SA-200,Main Control PCBA Sub-Assembly,Rev C,MAKE,PCS,1,0,,100,,,,,,,,,"FR-4 Lead-Free RoHS"',
    'BOM,SA-200,BP-301,ARM Cortex-M4 MCU Chip,Rev C,BUY,PCS,1,0.02,16.50,,,,,,,,,,"AEC-Q100 -40C to 125C"',
    'BOM,SA-200,BP-302,MLCC Capacitor Pack,Rev A,BUY,PCS,4,0.05,0.50,,,,,,,,,,"X7R Ceramic 50V"',
    'BOM,FG-100,BP-303,CNC Aluminum Housing,Rev A,BUY,PCS,1,0,12.00,,,,,,,,,,"6061-T6 Anodized Aluminum"',
    "ROUTING,,SA-200,,,,,,,,,10,SMT Placement & Reflow,WC-SMT-01,60,6,6,30,60,",
    "ROUTING,,FG-100,,,,,,,,,10,Final Assembly & Sealing,WC-ASM-02,30,12,0,30,0,",
    "ROUTING,,FG-100,,,,,,,,,20,Burn-In QC Test,WC-QC-04,0,6,6,30,30,"
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "FG-100-sample-bom-routing.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
function downloadSampleJsonTemplate() {
  const sample = {
    title: "FG-100 Industrial Sensor Module (Custom JSON Upload)",
    submitted_by: "Cost Engineer",
    department: "Production Engineering",
    change_notes: "Custom uploaded BOM & Routing revision for live verification.",
    proposed: FG100_PROPOSED_REV_B
  };
  const blob = new Blob([JSON.stringify(sample, null, 2)], {
    type: "application/json;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "FG-100-sample-bom-routing.json";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
export {
  downloadSampleCsvTemplate,
  downloadSampleJsonTemplate,
  exportAuditLogToCsv,
  formatCurrency,
  formatSignedCurrency,
  formatSignedPct,
  formatTimestamp
};



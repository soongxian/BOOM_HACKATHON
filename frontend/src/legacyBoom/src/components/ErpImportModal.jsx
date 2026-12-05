import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileUp,
  Trash2,
  X,
} from "lucide-react";
import { apiClient } from "../api/client.js";
import {
  downloadSampleCsvTemplate,
  downloadSampleJsonTemplate,
} from "../utils/formatters.js";

export function ErpImportModal({
  open,
  onClose,
  currentPayload,
  onImportPayload,
}) {
  const fileInputRef = useRef(null);
  const [filename, setFilename] = useState("");
  const [rawText, setRawText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCopied(false);
    setFilename("");
    if (currentPayload) {
      try {
        setRawText(JSON.stringify(currentPayload, null, 2));
      } catch {
        setRawText("");
      }
    } else {
      setRawText("");
    }
  }, [open, currentPayload]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose?.();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function detectFilename(content, explicitName) {
    if (explicitName) return explicitName;
    const trimmed = content.trim();
    return trimmed.startsWith("{") ? "pasted-bom.json" : "pasted-bom.csv";
  }

  async function handleFileSelect(file) {
    if (!file) return;
    setError(null);
    setFilename(file.name);
    try {
      const text = await file.text();
      setRawText(text);
    } catch {
      setError("Unable to read selected file.");
    }
  }

  function handleLoadIntoCanvas() {
    setError(null);
    if (!rawText.trim()) {
      setError("Paste JSON/CSV content or drop a BOM file before loading.");
      return;
    }
    try {
      const parsed = apiClient.parseUploadLocal(
        detectFilename(rawText, filename),
        rawText,
      );
      onImportPayload?.(parsed);
      onClose?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to parse BOM & Routing payload.",
      );
    }
  }

  async function handleCopyActiveJson() {
    setError(null);
    const source = currentPayload
      ? JSON.stringify(currentPayload, null, 2)
      : rawText;
    if (!source) {
      setError("No active payload available to copy.");
      return;
    }
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access was denied. Select and copy from the editor.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="erp-import-modal-title"
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-[#F8FAFC]">
          <div>
            <h2
              id="erp-import-modal-title"
              className="text-sm font-semibold text-slate-900"
            >
              ERP BOM &amp; Routing Import / Export
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload or paste JSON/CSV BOM trees to populate the interactive flow canvas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ERP import modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyActiveJson()}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                )}
                <span>{copied ? "Copied Active JSON" : "Copy Active JSON"}</span>
              </button>
              <button
                type="button"
                onClick={downloadSampleJsonTemplate}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Sample JSON</span>
              </button>
              <button
                type="button"
                onClick={downloadSampleCsvTemplate}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Sample CSV</span>
              </button>
            </div>
            {rawText && (
              <button
                type="button"
                onClick={() => {
                  setRawText("");
                  setFilename("");
                  setError(null);
                }}
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0] ?? null;
              void handleFileSelect(file);
            }}
            className={`border border-dashed rounded-lg p-5 text-center transition-colors ${
              dragging
                ? "border-[#1D4ED8] bg-blue-50/40"
                : "border-slate-300 bg-[#F8FAFC] hover:border-slate-400"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,text/csv,application/json"
              onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
              className="hidden"
            />
            <FileUp
              className="h-5 w-5 text-slate-400 mx-auto mb-2"
              aria-hidden="true"
            />
            <div className="text-xs font-medium text-slate-800">
              {filename ? (
                <span className="font-mono text-[#1D4ED8]">{filename}</span>
              ) : (
                "Drop .json or .csv ERP export here"
              )}
            </div>
            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Browse File
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="erp-payload-textarea"
              className="block text-xs font-medium text-slate-700"
            >
              Raw JSON or CSV Payload
            </label>
            <textarea
              id="erp-payload-textarea"
              rows={10}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (!filename.endsWith(".json") && !filename.endsWith(".csv")) {
                  setFilename("");
                }
                setError(null);
              }}
              placeholder='Paste JSON ({ "part_id": "FG-100", ... } or { "baseline": ..., "proposed": ... }) or CSV rows...'
              className="w-full p-3 text-xs font-mono bg-[#F8FAFC] border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleLoadIntoCanvas}
            className="h-9 px-4 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Load into Flow Canvas
          </button>
        </div>
      </div>
    </div>
  );
}

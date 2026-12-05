import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ArrowRight, Check, ChevronDown, Layers, LoaderCircle, RotateCcw, Settings2, Sparkles, Truck, Warehouse } from 'lucide-react'
import { computeCostRollup } from '@/legacyBoom/mock/costing/engine.js'
import { toOriginalBom, fromOriginalBom } from '@/legacyBoom/adapter.js'
import { productParts, productionSteps, patchProduct, productChanges, materialChoices, undoProductChange, ProductScene, BomBreakdown, IndustrialFlowCanvas, type OriginalBom, type ProductChange } from '@/legacyBoom/configureSupport'
import '@/legacyBoom/src/product-input.css'
import '@/legacyBoom/canvas.css'
import { bicycle, type BomNode } from '@/mock/data/everydayProducts'
import { api } from '@/api/client'
import { Badge } from '@/components/ui'
import type { Scenario, createScenarioDraft } from '@/mock/data/scenarios'

export type CostingRequest = { baseline: BomNode; proposed: BomNode; scenarioId: string; aiInstructions: string }
type Props = {
  draft: ReturnType<typeof createScenarioDraft> | null
  scenarios: Scenario[]
  loadingScenario: boolean
  onSelect: (scenario: Scenario) => void
  onUpdate: (update: (root: BomNode) => BomNode) => void
  onImport: (baseline: BomNode, proposed: BomNode) => void
  pipelineRunning: boolean
  onRun: (request: CostingRequest) => Promise<void>
}
const money = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(n);
const unitName = (code: string) =>
  ({ PCS: "piece", KG: "kilogram", SET: "set", M: "metre" } as Record<string, string>)[code] ??
  code?.toLowerCase() ??
  "unit";
function RangeControl({
  label,
  value,
  current,
  max = 100,
  min = 0,
  step = 0.1,
  format = (n: number) => String(n),
  disabled,
  onChange,
}: { label: string; value: number; current?: number | null; max?: number; min?: number; step?: number; format?: (value: number) => string; disabled: boolean; onChange: (value: number) => void }) {
  const upper = Math.max(max, value, current ?? 0, min + step);
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <div className="touch-range">
      <div className="touch-range-label">
        <span>{label}</span>
        <strong>{format(value)}</strong>
      </div>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={upper}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--range-progress": `${((value - min) / (upper - min)) * 100}%` } as CSSProperties}
      />
      <div className="touch-range-ends">
        <span>{format(min)}</span>
        <span>
          {current != null ? `Current: ${format(current)}` : "Planning input"}
        </span>
        <span>{format(upper)}</span>
      </div>
      <label className="exact-input">
        Enter exact value
        <input
          type="number"
          min={min}
          step={step}
          aria-label={`${label} exact value`}
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const n = Number(text);
            if (
              text.trim() &&
              Number.isFinite(n) &&
              n >= min &&
              (step !== 1 || Number.isInteger(n))
            )
              onChange(n);
            else setText(String(value));
          }}
        />
      </label>
    </div>
  );
}
export default function SubmissionInputFlow({ draft, scenarios: cards, loadingScenario, onSelect, onUpdate, onImport, pipelineRunning, onRun }: Props) {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const submitting = sending || pipelineRunning
  const root = draft?.proposed ?? bicycle
  const baseline = draft?.baseline ?? bicycle
  const draftBaseline = useMemo(() => toOriginalBom(baseline) as OriginalBom, [baseline])
  const draftProposed = useMemo(() => toOriginalBom(root) as OriginalBom, [root])
  const activeScenarioId = draft?.scenarioId
  const loadingScenarios = loadingScenario
  const scenarios = useMemo(() => cards.map((card) => ({ ...card, scenario_id: card.id, short_label: card.title, baseline: toOriginalBom(card.baseline) as OriginalBom })), [cards])
  const draftMeta = { title: root.part_name }
  const onSelectScenario = (scenario: { scenario_id: string }) => {
    const card = cards.find((card) => card.id === scenario.scenario_id)
    if (card) onSelect(card)
  }
  const onChangeProposed = (node: OriginalBom) => onUpdate(() => fromOriginalBom(node) as BomNode)
  const onResetDraft = () => onUpdate((current) => ({ ...structuredClone(baseline), revision: current.revision }))
  const onImportPayload = (payload: { baseline: OriginalBom; proposed: OriginalBom }) => onImport(fromOriginalBom(payload.baseline) as BomNode, fromOriginalBom(payload.proposed) as BomNode)
  async function onInjectMutation() {
    if (submitting) return
    setSending(true)
    setError('')
    try {
      const pair = await api.inject(draft?.scenarioId ?? 'bicycle-custom', { baseline, proposed: root })
      onImport(pair.baseline, pair.proposed)
    } catch {
      setError('Could not inject a draft anomaly. Try again when the backend is available.')
    } finally { setSending(false) }
  }
  async function onProceedToPipeline() {
    if (submitting) return
    setSending(true)
    setError('')
    try {
      await onRun({ baseline: structuredClone(baseline), proposed: structuredClone({ ...root, revision: draft ? root.revision : 'B' }), scenarioId: draft?.scenarioId ?? 'bicycle-custom', aiInstructions: '' })
    } catch {
      setError('Costing could not be submitted. Try again.')
    } finally { setSending(false) }
  }
  const [selected, setSelected] = useState(0),
    [operationIndex, setOperationIndex] = useState(0);
  const [advanced, setAdvanced] = useState(false);
  useEffect(() => {
    setSelected(0);
    setOperationIndex(0);
    setAdvanced(false);
  }, [activeScenarioId]);
  const parts = useMemo(() => productParts(draftProposed), [draftProposed]);
  const approvedParts = useMemo(
    () => productParts(draftBaseline),
    [draftBaseline],
  );
  const operations = useMemo(
    () => productionSteps(draftProposed),
    [draftProposed],
  );
  const oldOperations = useMemo(
    () => productionSteps(draftBaseline),
    [draftBaseline],
  );
  const part = parts[selected] ?? parts[0];
  const approved =
    part && approvedParts.find((p) => p.path.join() === part.path.join());
  const operation = operations[operationIndex] ?? operations[0];
  const oldOperation =
    operation &&
    oldOperations.find(
      (p) =>
        p.path.join() === operation.path.join() &&
        p.step.op_seq === operation.step.op_seq,
    );
  const changes = useMemo(
    () => productChanges(draftBaseline, draftProposed),
    [draftBaseline, draftProposed],
  );
  const preview = useMemo(() => {
    try {
      if (!draftBaseline || !draftProposed) return null;
      return {
        baseline: computeCostRollup(draftBaseline),
        proposed: computeCostRollup(draftProposed),
      };
    } catch {
      return null;
    }
  }, [draftBaseline, draftProposed]);
  function edit(field: string, value: string | number) {
    if (part)
      onChangeProposed?.(patchProduct(draftProposed, part.path, field, value));
  }
  function editOperation(field: string, value: number) {
    if (operation)
      onChangeProposed?.(
        patchProduct(
          draftProposed,
          operation.path,
          field,
          value,
          operation.index,
        ),
      );
  }
  function editSection(section: 'warehouse' | 'logistics', field: string, value: number) {
    const copy = structuredClone(draftProposed);
    if (section === 'warehouse') copy.warehouse = { storage_days: 0, ...copy.warehouse, [field]: value };
    else copy.logistics = { freight_cost_per_shipment: 0, shipment_lot_size: 100, ...copy.logistics, [field]: value };
    onChangeProposed?.(copy);
  }
  const delta = preview
    ? preview.proposed.unit_standard_cost - preview.baseline.unit_standard_cost
    : null;
  const valueLabel = (c: ProductChange, value: ProductChange["before"]) =>
    value == null
      ? "Not specified"
      : c.unit === "USD"
        ? money(Number(value))
        : c.unit === "%"
          ? `${Number((Number(value) * 100).toFixed(2))}%`
          : `${value}${c.unit ? ` ${c.unit}` : ""}`;
  return (
    <div className="touch-input">
      <div className="touch-page-title">
        <div>
          <span className="touch-eyebrow">
            CONFIGURE A CHANGE · SEE THE WHOLE IMPACT
          </span>
          <h1>A small change. What happens next?</h1>
          <p>
            Pick a bicycle scenario, click a part, and try a new material or supplier
            price.
          </p>
        </div>
        <span className="example-label">
          Example products · illustrative costs in USD
        </span>
      </div>
      <nav aria-label="Choose a bicycle scenario" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {scenarios.map((scenario) => {
          const selected = activeScenarioId === scenario.scenario_id
          const outcomeColor = {
            red: 'border-red-100 bg-red-50 text-red-800',
            amber: 'border-amber-100 bg-amber-50 text-amber-800',
            green: 'border-green-100 bg-green-50 text-green-800',
            blue: 'border-blue-100 bg-blue-50 text-blue-800',
          }[scenario.tone]
          return (
            <button key={scenario.scenario_id} type="button" disabled={submitting}
              aria-pressed={selected} onClick={() => onSelectScenario(scenario)}
              className={'flex min-w-0 flex-col items-start gap-1.5 rounded-[9px] border p-3 text-left font-product focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' + (selected
                ? 'border-[#7898E1] bg-[#F8FAFF] ring-2 ring-blue-100'
                : 'border-line bg-white hover:border-[#7898E1]')}>
              <span className="flex w-full items-center justify-between gap-1 text-xs text-product">{scenario.stage}{selected && <Check size={16} className="text-accent" aria-hidden="true" />}</span>
              <span className="text-sm font-semibold">{scenario.title}</span>
              <Badge className={'mt-auto rounded-md ' + outcomeColor}>{scenario.outcome}</Badge>
            </button>
          )
        })}
      </nav>
      {error && <p role="alert" className="touch-empty">{error}</p>}
      {loadingScenarios && (
        <div className="touch-empty" role="status">
          Loading product specifications…
        </div>
      )}
      {draftBaseline && draftProposed && (
        <>
          <div className="touch-editor-grid">
            <section className="touch-visual-panel">
              <div className="touch-panel-title">
                <div>
                  <span className="touch-eyebrow">01 / PICK A PART</span>
                  <h2>{draftProposed.part_name}</h2>
                </div>
                <span className="touch-pill">{parts.length} parts</span>
              </div>
              <ProductScene
                product={draftProposed}
                parts={parts}
                selected={selected}
                onSelect={setSelected}
                disabled={submitting}
              />
              {parts.some(({ path }) => path.length > 1) ? (
                <BomBreakdown product={draftProposed} parts={parts} selected={selected} onSelect={setSelected} disabled={submitting} />
              ) : (
              <div className="touch-parts-list" aria-label="Product parts">
                {parts.map((p, i) => (
                  <button
                    type="button"
                    disabled={submitting}
                    aria-pressed={selected === i}
                    key={p.path.join()}
                    className={selected === i ? "selected" : ""}
                    onClick={() => setSelected(i)}
                  >
                    <b>{i + 1}</b>
                    {p.node.part_name}
                  </button>
                ))}
              </div>
              )}
            </section>
            <section className="touch-config-panel">
              <div className="touch-panel-title">
                <div>
                  <span className="touch-eyebrow">
                    02 / CONFIGURE YOUR CHANGE
                  </span>
                  <h2>{part?.node.part_name ?? "Product specification"}</h2>
                </div>
                <Layers size={21} />
              </div>
              {part ? (
                <>
                  <div className="touch-field-heading">
                    <strong>Choose the material</strong>
                    <span>
                      Current:{" "}
                      {approved?.node.material_spec || "Approved specification"}
                    </span>
                  </div>
                  <div
                    className="touch-material-options"
                    role="group"
                    aria-label={`${part.node.part_name} material`}
                  >
                    {materialChoices(part.node, approved?.node).map(
                      (spec, i) => (
                        <button
                          type="button"
                          disabled={submitting}
                          key={spec}
                          aria-pressed={part.node.material_spec === spec}
                          className={
                            part.node.material_spec === spec ? "selected" : ""
                          }
                          onClick={() => edit("material_spec", spec)}
                        >
                          <span className={`material-swatch swatch-${i % 4}`} />
                          <span>
                            <strong>{spec}</strong>
                            <small>
                              {spec === approved?.node.material_spec
                                ? "Current specification"
                                : "Alternative · confirm suitability"}
                            </small>
                          </span>
                          {part.node.material_spec === spec && (
                            <Check size={15} />
                          )}
                        </button>
                      ),
                    )}
                  </div>
                  <details className="touch-custom-material">
                    <summary>Use another material specification</summary>
                    <label>
                      Supplier material description
                      <input
                        aria-label="Custom material specification"
                        type="text"
                        key={part.node.part_id + part.node.material_spec}
                        defaultValue={part.node.material_spec || ""}
                        disabled={submitting}
                        onBlur={(e) => {
                          if (e.target.value.trim())
                            edit("material_spec", e.target.value.trim());
                        }}
                      />
                    </label>
                  </details>
                  <RangeControl
                    label={`Supplier price per ${unitName(part.node.uom)}`}
                    value={part.node.unit_price ?? 0}
                    current={approved?.node.unit_price}
                    max={Math.max((approved?.node.unit_price ?? 10) * 2, 5)}
                    step={0.05}
                    format={money}
                    disabled={submitting}
                    onChange={(v) => edit("unit_price", v)}
                  />
                  <p className="touch-input-note">
                    <Sparkles size={15} /> You enter the quote. AI checks the
                    engineering context after submission. Changing material does
                    not invent a new price or production time.
                  </p>
                </>
              ) : (
                <p className="touch-empty">
                  This product has no purchased parts. Use the engineering
                  editor below.
                </p>
              )}
            </section>
          </div>
          <section className="touch-operations">
            <div className="touch-panel-title">
              <div>
                <span className="touch-eyebrow">KEEP THE REAL WORKFLOW</span>
                <h2>Production, storage & delivery</h2>
                <p>
                  Existing settings are prefilled. Open only what you need to
                  change.
                </p>
              </div>
              <Settings2 size={20} />
            </div>
            <div className="touch-operations-grid">
              <details>
                <summary>
                  <Settings2 size={17} />
                  <span>
                    <strong>Production & labour</strong>
                    <small>
                      {operation
                        ? `${operation.step.run_time_min} min · ${money(operation.step.labor_rate_per_hr)}/hour`
                        : "No operations"}
                    </small>
                  </span>
                  <ChevronDown size={15} />
                </summary>
                <div className="touch-detail-content">
                  {operation && (
                    <>
                      <label className="touch-select">
                        Production step
                        <select
                          aria-label="Production step"
                          value={operationIndex}
                          disabled={submitting}
                          onChange={(e) =>
                            setOperationIndex(Number(e.target.value))
                          }
                        >
                          {operations.map((op, i) => (
                            <option
                              value={i}
                              key={`${op.path.join()}-${op.index}`}
                            >
                              {op.step.op_name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <RangeControl
                        label="Run time per product"
                        value={operation.step.run_time_min ?? 0}
                        current={oldOperation?.step.run_time_min}
                        max={Math.max(
                          (oldOperation?.step.run_time_min ?? 10) * 2,
                          30,
                        )}
                        step={0.1}
                        format={(v) => `${v} min`}
                        disabled={submitting}
                        onChange={(v) => editOperation("run_time_min", v)}
                      />
                      <RangeControl
                        label="Labour rate per hour"
                        value={operation.step.labor_rate_per_hr ?? 0}
                        current={oldOperation?.step.labor_rate_per_hr}
                        max={100}
                        step={0.5}
                        format={money}
                        disabled={submitting}
                        onChange={(v) => editOperation("labor_rate_per_hr", v)}
                      />
                      <p>
                        Enter a measured or estimated cycle time. AI checks
                        plausibility; machine and setup settings remain in the
                        engineering plan.
                      </p>
                    </>
                  )}
                </div>
              </details>
              <details>
                <summary>
                  <Warehouse size={17} />
                  <span>
                    <strong>Warehouse</strong>
                    <small>
                      {draftProposed.warehouse?.storage_days ?? 0} days in
                      storage
                    </small>
                  </span>
                  <ChevronDown size={15} />
                </summary>
                <div className="touch-detail-content">
                  <RangeControl
                    label="Days in storage"
                    value={draftProposed.warehouse?.storage_days ?? 0}
                    current={draftBaseline.warehouse?.storage_days ?? 0}
                    max={60}
                    step={1}
                    format={(v) => `${v} days`}
                    disabled={submitting}
                    onChange={(v) =>
                      editSection("warehouse", "storage_days", v)
                    }
                  />
                  <p>
                    Handling, packaging and storage rates are carried from the
                    existing plan.
                  </p>
                </div>
              </details>
              <details>
                <summary>
                  <Truck size={17} />
                  <span>
                    <strong>Delivery</strong>
                    <small>
                      {money(
                        draftProposed.logistics?.freight_cost_per_shipment ?? 0,
                      )}{" "}
                      / shipment
                    </small>
                  </span>
                  <ChevronDown size={15} />
                </summary>
                <div className="touch-detail-content">
                  <RangeControl
                    label="Freight per shipment"
                    value={
                      draftProposed.logistics?.freight_cost_per_shipment ?? 0
                    }
                    current={
                      draftBaseline.logistics?.freight_cost_per_shipment ?? 0
                    }
                    max={1000}
                    step={5}
                    format={money}
                    disabled={submitting}
                    onChange={(v) =>
                      editSection("logistics", "freight_cost_per_shipment", v)
                    }
                  />
                  <RangeControl
                    label="Units per shipment"
                    value={draftProposed.logistics?.shipment_lot_size ?? 100}
                    current={draftBaseline.logistics?.shipment_lot_size}
                    min={1}
                    max={1000}
                    step={1}
                    disabled={submitting}
                    onChange={(v) =>
                      editSection("logistics", "shipment_lot_size", v)
                    }
                  />
                  <p>
                    Freight is allocated per unit using the shipment lot size in
                    the costing model.
                  </p>
                </div>
              </details>
            </div>
          </section>
          <section className="touch-change-review">
            <div className="touch-panel-title">
              <div>
                <span className="touch-eyebrow">
                  03 / REVIEW BEFORE SUBMITTING
                </span>
                <h2>
                  Your change list{" "}
                  <span className="change-count">{changes.length}</span>
                </h2>
                <p>
                  Compared with the current approved product. Example proposals
                  may already contain changes.
                </p>
              </div>
              <button
                className="touch-text-button"
                type="button"
                disabled={submitting || !changes.length}
                onClick={() => {
                  const copy = structuredClone(draftBaseline);
                  copy.revision = draftProposed.revision;
                  onChangeProposed?.(copy);
                }}
              >
                <RotateCcw size={14} /> Restore current product
              </button>
            </div>
            {changes.length ? (
              <ul className="touch-changes">
                {changes.map((c, i) => (
                  <li
                    key={`${c.path.join()}-${c.section}-${c.index}-${c.field}`}
                  >
                    <div>
                      <strong>{c.name}</strong>
                      <small>{c.label}</small>
                    </div>
                    <div className="touch-change-values">
                      <span>{valueLabel(c, c.before)}</span>
                      <ArrowRight size={14} />
                      <strong>{valueLabel(c, c.after)}</strong>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        onChangeProposed?.(undoProductChange(draftProposed, c))
                      }
                      aria-label={`Undo ${c.name} ${c.label}`}
                    >
                      <RotateCcw size={14} />
                      <span>Undo</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="touch-empty">
                No changes yet. Select a part and try a material or price
                change.
              </p>
            )}
            <div className="touch-submit-bar">
              <div>
                <span>Instant estimate · per product</span>
                <div>
                  <small>
                    {preview ? money(preview.baseline.unit_standard_cost) : "—"}
                  </small>
                  <ArrowRight size={18} />
                  <strong>
                    {preview
                      ? money(preview.proposed.unit_standard_cost)
                      : "Review required"}
                  </strong>
                  {delta != null && (
                    <em className={delta > 0 ? "increase" : "decrease"}>
                      {delta > 0 ? "+" : ""}
                      {money(delta)}
                    </em>
                  )}
                </div>
                <p>
                  Includes the current manufacturing plan. Final validation and
                  AI findings follow submission.
                </p>
              </div>
              <button
                type="button"
                className="touch-submit"
                disabled={submitting}
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: "instant" });
                  onProceedToPipeline?.();
                }}
              >
                {submitting ? (
                  <LoaderCircle size={18} className="input-spin" />
                ) : (
                  <Sparkles size={18} />
                )}
                {submitting ? "Submitting…" : "Run Costing"}
                <ArrowRight size={16} />
              </button>
            </div>
          </section>
          <section className="touch-advanced">
            <button
              type="button"
              className="touch-advanced-toggle"
              aria-expanded={advanced}
              onClick={() => setAdvanced((v) => !v)}
            >
              <Settings2 size={15} />
              <span>Engineering editor & imports</span>
              <small>
                Full flow canvas, technical fields, JSON / CSV and AI
                instructions
              </small>
              <ChevronDown size={15} />
            </button>
            {advanced && (
              <IndustrialFlowCanvas
                baseline={draftBaseline}
                proposed={draftProposed}
                onChangeProposed={onChangeProposed}
                onResetProposed={onResetDraft}
                mode="INPUT"
                onRunPipeline={onProceedToPipeline}
                submitting={submitting}
                onInjectAnomaly={onInjectMutation}
                onImportPayload={onImportPayload}
                title={draftMeta?.title || draftProposed.part_name}
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}

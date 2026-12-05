import { finishColor, materialLabel } from "@/legacyBoom/materialFinish"
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, Layers, LoaderCircle, RotateCcw, Sparkles } from 'lucide-react'
import { computeCostRollup } from '@/legacyBoom/mock/costing/engine.js'
import { toOriginalBom, fromOriginalBom } from '@/legacyBoom/adapter.js'
import { productParts, patchProduct, productChanges, materialChoices, undoProductChange, ProductScene, BomBreakdown, IndustrialFlowCanvas, type OriginalBom, type ProductChange } from '@/legacyBoom/configureSupport'
import '@/legacyBoom/src/product-input.css'
import '@/legacyBoom/canvas.css'
import { bicycle, type BomNode } from '@/mock/data/everydayProducts'
import { api } from '@/api/client'
import { Badge, Button } from '@/components/ui'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import RangeControl from '@/components/RangeControl'
import WorkflowOverview from '@/components/WorkflowOverview'
import type { Scenario, createScenarioDraft } from '@/mock/data/scenarios'

declare const __BICYCLE_MATERIAL_PRICES__: Record<string, Record<string, number>>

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
  onEditWorkflow: () => void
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
export default function SubmissionInputFlow({ draft, scenarios: cards, loadingScenario, onSelect, onUpdate, onImport, pipelineRunning, onRun, onEditWorkflow }: Props) {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const submitting = sending || pipelineRunning
  const root = draft?.proposed ?? bicycle
  const baseline = draft?.baseline ?? bicycle
  const draftBaseline = useMemo(() => toOriginalBom(baseline) as OriginalBom, [baseline])
  const draftProposed = useMemo(() => toOriginalBom(root) as OriginalBom, [root])
  const activeScenarioId = draft?.scenarioId
  const loadingScenarios = loadingScenario
  const scenarios = useMemo(() => cards.filter((card) => card.id !== 'bicycle-data-check').map((card) => ({ ...card, scenario_id: card.id, short_label: card.title, baseline: toOriginalBom(card.baseline) as OriginalBom })), [cards])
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
  const [selected, setSelected] = useState(0);
  useEffect(() => {
    setSelected(0);
  }, [activeScenarioId]);
  const parts = useMemo(() => productParts(draftProposed), [draftProposed]);
  const approvedParts = useMemo(
    () => productParts(draftBaseline),
    [draftBaseline],
  );
  const part = parts[selected] ?? parts[0];
  const approved =
    part && approvedParts.find((p) => p.path.join() === part.path.join());
  const scenarioRoot = cards.find((card) => card.id === activeScenarioId)?.proposed
  const scenarioPart = part?.path.reduce<BomNode | undefined>(
    (node, index) => node?.children[index], scenarioRoot,
  )
  const options = part ? materialChoices(part.node, approved?.node) : []
  if (scenarioPart && scenarioPart.part_id === part?.node.part_id && scenarioPart.material_spec && !options.includes(scenarioPart.material_spec)) {
    options.push(scenarioPart.material_spec)
  }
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
  function demoPrice(spec: string) {
    const base = approved?.node
    if (!base || base.unit_price == null) return undefined
    if (spec === base.material_spec) return base.unit_price
    return __BICYCLE_MATERIAL_PRICES__[base.part_id]?.[spec]
  }
  function selectMaterial(spec: string) {
    if (!part || part.node.material_spec === spec) return
    const next = patchProduct(draftProposed, part.path, "material_spec", spec)
    const price = demoPrice(spec)
    onChangeProposed(price === undefined ? next : patchProduct(next, part.path, "unit_price", price))
  }
  function edit(field: string, value: string | number) {
    if (part)
      onChangeProposed?.(patchProduct(draftProposed, part.path, field, value));
  }
  const delta = preview
    ? preview.proposed.unit_standard_cost - preview.baseline.unit_standard_cost
    : null;
  const valueLabel = (c: ProductChange, value: ProductChange["before"]) =>
    c.field === "material_spec" && typeof value === "string"
      ? materialLabel(c.path.reduce((node, index) => node.children[index], draftProposed).part_id, value)
      :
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
        </div>
      </div>
      <nav aria-label="Choose a bicycle scenario" className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                  </div>
                  <div
                    className="touch-material-options"
                    role="group"
                    aria-label={`${part.node.part_name} material`}
                  >
                    {options.map(
                      (spec) => (
                        <button
                          type="button"
                          disabled={submitting}
                          key={spec}
                          aria-pressed={part.node.material_spec === spec}
                          className={
                            part.node.material_spec === spec ? "selected" : ""
                          }
                          onClick={() => selectMaterial(spec)}
                        >
                          <span className="material-swatch" aria-hidden="true" style={{ background: "linear-gradient(135deg, " + finishColor(spec) + " 36%, color-mix(in srgb, " + finishColor(spec) + " 67%, #172725))" }} />
                          <span>
                            <strong>{materialLabel(part.node.part_id, spec)}</strong>
                            <small>
                              {spec === approved?.node.material_spec
                                ? "Current specification"
                                : demoPrice(spec) !== undefined ? "Price " + money(demoPrice(spec)!) : "Enter supplier price"}
                            </small>
                          </span>
                          {part.node.material_spec === spec && (
                            <Check size={15} />
                          )}
                        </button>
                      ),
                    )}
                  </div>
                  <RangeControl
                    label={`Supplier price per ${unitName(part.node.uom)}`}
                    prefix="$"
                    fixedDecimals={2}
                    value={part.node.unit_price ?? 0}
                    current={approved?.node.unit_price}
                    max={Math.max((approved?.node.unit_price ?? 10) * 2, 5)}
                    step={0.05}
                    format={money}
                    disabled={submitting}
                    onChange={(v) => edit("unit_price", v)}
                  />
                </>
              ) : (
                <p className="touch-empty">
                  This product has no purchased parts. Use the engineering
                  editor below.
                </p>
              )}
            </section>
          </div>
          <WorkflowOverview proposed={root} onEdit={onEditWorkflow} />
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
              </div>
              <Button
                variant="outline"
                type="button"
                disabled={submitting || !changes.length}
                onClick={() => {
                  const copy = structuredClone(draftBaseline);
                  copy.revision = draftProposed.revision;
                  onChangeProposed?.(copy);
                }}
              >
                <RotateCcw size={14} aria-hidden="true" /> Restore current product
              </Button>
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
              <Empty role="status"><EmptyHeader><EmptyTitle>No changes yet</EmptyTitle></EmptyHeader></Empty>
            )}
          </section>
          <section className="touch-advanced" aria-label="Engineering editor and imports">
              <IndustrialFlowCanvas
                baseline={draftBaseline}
                proposed={draftProposed}
                onChangeProposed={onChangeProposed}
                onResetProposed={onResetDraft}
                mode="INPUT"
                submitting={submitting}
                onInjectAnomaly={onInjectMutation}
                onImportPayload={onImportPayload}
                title={draftMeta?.title || draftProposed.part_name}
              />
          </section>
        </>
      )}
            <div className="touch-submit-bar touch-submit-bar--sticky">
              <div>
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
    </div>
  );
}

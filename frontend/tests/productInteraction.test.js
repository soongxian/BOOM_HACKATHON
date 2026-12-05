import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { AxiosError } from 'axios'

const source = new URL('../src/', import.meta.url)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) return nextResolve(new URL(specifier.slice(2) + '.ts', source).href, context)
    if (specifier.startsWith('.') && context.parentURL?.startsWith(source.href) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      return nextResolve(specifier + '.ts', context)
    }
    return nextResolve(specifier, context)
  },
})

const { bicycle } = await import('../src/mock/data/everydayProducts.ts')
const { scenarios, createScenarioDraft } = await import('../src/mock/data/scenarios.ts')
const { estimateCost } = await import('../src/mock/costing/engine.ts')
const { demoSnapshots } = await import('../src/mock/pipeline/demo.ts')
const { flattenBom, parseNonnegative, updatePart } = await import('../src/utils/productInteraction.ts')
const { reviewChanges } = await import('../src/utils/changeReview.ts')
const { resolvePatch } = await import('../src/utils/analysisPatches.ts')
const { unreachable } = await import('../src/api/client.ts')
const { acceptSnapshot, isProcessingComplete, isTerminal, submissionRequest } = await import('../src/api/adapter.ts')
const { csvSample, jsonSample, parseErpBom } = await import('../src/utils/erpImport.ts')

const part = (root, id) => flattenBom(root).find((node) => node.part_id === id)
const frame = (root) => part(root, 'BIKE-FRAME')
const hub = (root) => part(root, 'BIKE-HUB')

test('draft and edits keep approved BOM and fixture immutable', () => {
  const draft = createScenarioDraft(scenarios[5])
  const original = structuredClone(draft.baseline)
  const changed = updatePart(draft.proposed, 'BIKE-BEARING', (node) => ({ ...node, unit_price: 1.25 }))
  assert.deepEqual(draft.baseline, original)
  assert.deepEqual(bicycle, original)
  assert.equal(hub(changed).children[0], hub(draft.proposed).children[0])
  assert.equal(part(draft.proposed, 'BIKE-BEARING').unit_price, 0.60)
  assert.equal(part(changed, 'BIKE-BEARING').unit_price, 1.25)
})

test('axle and bearing keep distinct IDs through nested selection and updates', () => {
  const axle = part(bicycle, 'BIKE-AXLE')
  const bearing = part(bicycle, 'BIKE-BEARING')
  assert.equal(axle, hub(bicycle).children[0])
  assert.equal(bearing, hub(bicycle).children[1])
  const changed = updatePart(bicycle, axle.part_id, (node) => ({ ...node, qty_per: 3 }))
  assert.equal(part(changed, axle.part_id).qty_per, 3)
  assert.equal(part(changed, bearing.part_id), bearing)
})

test('material selection preserves supplier price and production time', () => {
  const changed = updatePart(bicycle, 'BIKE-FRAME', (node) => ({ ...node, material_spec: 'aluminium alloy' }))
  assert.deepEqual(frame(changed), { ...frame(bicycle), material_spec: 'aluminium alloy' })
  assert.equal(changed.routing_steps, bicycle.routing_steps)
  assert.equal(estimateCost(changed), estimateCost(bicycle))
})

test('undo restores one field and preserves unrelated labour', () => {
  const { baseline, proposed } = createScenarioDraft(scenarios[2])
  const price = reviewChanges(baseline, proposed).find((change) => change.field === 'unit_price')
  const undone = price.undo(proposed)
  assert.equal(frame(undone).unit_price, 55)
  assert.equal(undone.routing_steps[0].labour_minutes, 60)
  assert.equal(frame(proposed).unit_price, 50)
  assert.equal(baseline.routing_steps[0].labour_minutes, 18)
})

test('numeric commit rejects empty, negative and nonfinite text, and accepts exact values', () => {
  for (const text of ['', ' ', '-0.01', 'Infinity', '1e999', 'N/A']) assert.equal(parseNonnegative(text), undefined)
  assert.equal(parseNonnegative('0'), 0)
  assert.equal(parseNonnegative('101.037'), 101.037)
})

test('suggestion targets only the matching operation on the named nested part', () => {
  const patch = resolvePatch(bicycle, { entity_id: 'BIKE-HUB', target_type: 'routing', op_seq: 10, field: 'run_time_min', patch: { value: 3 } })
  assert.ok(patch)
  const edited = patch.apply(bicycle)
  assert.equal(hub(edited).routing_steps[0].labour_minutes, 3)
  assert.equal(edited.children[1].routing_steps[0].labour_minutes, 5)
  assert.equal(edited.routing_steps[0].labour_minutes, 18)
  assert.equal(hub(bicycle).routing_steps[0].labour_minutes, 1)
  assert.equal(resolvePatch(bicycle, { entity_id: 'BIKE-HUB', op_seq: 99, field: 'run_time_min', patch: { value: 3 } }), null)
})

for (const [name, root, expected] of [
  ['baseline', bicycle, '235.55'],
  ['hidden cost', scenarios[2].proposed, '249.03'],
  ['freight', scenarios[3].proposed, '273.55'],
  ['routine', scenarios[4].proposed, '236.05'],
]) {
  test(name + ' estimate is ' + expected, () => assert.equal(estimateCost(root)?.toFixed(2), expected))
}

test('negative bearing quantity blocks hard checks and removes the estimate', () => {
  const { baseline, proposed } = scenarios[0]
  const request = { title: 'Bicycle', submitted_by: 'Tester', department: 'Engineering', change_notes: '',
    materiality_threshold_pct: 5, use_cached_ai: true, baseline, proposed }
  assert.equal(estimateCost(proposed), null)
  const final = demoSnapshots(request).at(-1)
  assert.equal(final.status, 'BLOCKED_HARD_RULE')
  assert.equal(final.hard_rule_violations[0].part_id, 'BIKE-BEARING')
  assert.equal(final.ai_semantic_result, undefined)
})

test('only transport failures trigger offline mode, including explicitly marked proxy failures', () => {
  const response = (status, headers = {}) => new AxiosError('response error', undefined, undefined, undefined, { status, headers })
  assert.equal(unreachable(new AxiosError('Network Error', 'ERR_NETWORK')), true)
  assert.equal(unreachable(response(503, { 'x-boom-api-unreachable': '1' })), true)
  for (const status of [400, 409, 422, 500, 502, 503]) assert.equal(unreachable(response(status)), false)
})

test('CSV and JSON retain the same nested assembly, even with CSV rows out of order', () => {
  const [header, ...rows] = csvSample.split('\n')
  const csv = parseErpBom([header, ...rows.reverse()].join('\n'), 'CSV')
  assert.deepEqual(csv, parseErpBom(jsonSample, 'JSON'))
  assert.equal(csv.children[0].children[0].part_id, 'DEMO-BOLT')
  assert.equal(estimateCost(csv), 2)
})

test('ERP import rejects missing parents, duplicate siblings, cycles, and invalid numbers', () => {
  assert.throws(() => parseErpBom(csvSample.replace('DEMO-MODULE,DEMO-BOLT', 'MISSING,DEMO-BOLT'), 'CSV'), /Missing parent MISSING/)
  assert.throws(() => parseErpBom(csvSample + '\n' + csvSample.split('\n').at(-1), 'CSV'), /Duplicate sibling/)
  assert.throws(() => parseErpBom(csvSample.replace(',DEMO-ASSY,', 'DEMO-BOLT,DEMO-ASSY,'), 'CSV'), /Cycle/)
  assert.throws(() => parseErpBom(csvSample.replace('0.25', '-1'), 'CSV'), /unit_price.*nonnegative/)
  assert.throws(() => parseErpBom(jsonSample.replace('"qty_per": 4', '"qty_per": "4"'), 'JSON'), /qty_per.*nonnegative/)
})


test('tracking ends at finance review without making finance decisions terminal prematurely', () => {
  for (const status of ['QUEUED', 'HARD_PASSED', 'AI_PASSED', 'COSTED', 'INVESTIGATED']) {
    assert.equal(isProcessingComplete(status), false)
  }
  for (const status of ['AWAITING_FINANCE', 'APPROVED', 'REJECTED', 'BLOCKED_HARD_RULE', 'BLOCKED_AI_SEMANTIC', 'FAILED']) {
    assert.equal(isProcessingComplete(status), true)
  }
  assert.equal(isTerminal('AWAITING_FINANCE'), false)
  const awaiting = { submission_id: 'test', status: 'AWAITING_FINANCE' }
  for (const status of ['APPROVED', 'REJECTED']) {
    const decision = { ...awaiting, status }
    assert.equal(acceptSnapshot(awaiting, decision), decision)
    assert.equal(acceptSnapshot(decision, awaiting), decision)
  }
})


const { auditSummary, evidenceCosts, evidenceVariance, evidenceStages, evidenceChanges } = await import('../src/utils/auditEvidence.ts')

test('audit report uses recorded backend amounts and displays finance metadata', () => {
  const variance = { old_standard_cost: 100, new_standard_cost: 112, cost_delta: 12, cost_delta_pct: 12,
    price_variance: 9, labor_variance: 3, reconciliation_residual: 0 }
  assert.deepEqual(evidenceCosts(variance), { baseline: 100, proposed: 112, delta: 12, pct: 12 })
  assert.deepEqual(evidenceVariance(variance), [{ name: 'Price', value: 9 }, { name: 'Labour', value: 3 }, { name: 'Reconciliation residual', value: 0 }])
  const summary = auditSummary({ submission_id: '123', title: 'Bicycle B', reviewer_name: 'Alex', decision: 'APPROVE', delta: 12, cost_delta_pct: 12, risk_level: 'MEDIUM' })
  assert.equal(summary.status, 'Approved')
  assert.equal(summary.title, 'Bicycle B')
  assert.equal(summary.reviewer, 'Alex')
  assert.equal(summary.risk, 'MEDIUM')
  assert.equal(summary.pct, 12)
  assert.equal(auditSummary({ submission_id: 'old-log', decision: 'REJECT', delta: 0 }).status, 'Rejected')
  assert.equal(evidenceCosts({ baseline_total: 0, proposed_total: 10, delta_pct: null }).pct, undefined)
})

test('audit BOM changes include scalar differences, structural changes and revision changes', () => {
  const baseline = structuredClone(bicycle)
  const proposed = structuredClone(baseline)
  proposed.revision = 'B'
  const frame = proposed.children.find((node) => node.part_id === 'BIKE-FRAME')
  frame.unit_price = 65
  const removed = proposed.children.pop()
  proposed.children.push({ ...structuredClone(removed), part_id: 'NEW-PART', part_name: 'New part' })
  const changes = evidenceChanges(baseline, proposed)
  assert.ok(changes.some((row) => row.field === 'Revision' && row.before === 'A' && row.after === 'B'))
  assert.ok(changes.some((row) => row.field === 'Unit price' && row.before === '$55.00' && row.after === '$65.00'))
  assert.ok(changes.some((row) => row.kind === 'Added' && row.component.includes('NEW-PART')))
  assert.ok(changes.some((row) => row.kind === 'Removed' && row.component.includes(removed.part_id)))
  assert.deepEqual(evidenceChanges(baseline, baseline), [])
})

const { buildEvidenceReportPdf } = await import('../src/utils/auditEvidencePdf.ts')

test('audit export creates a complete PDF and treats supplied markup as text', () => {
  const { baseline, proposed } = scenarios[2]
  const request = { title: '<script>alert(1)</script>', submitted_by: 'Tester', department: 'Engineering', change_notes: '<b>change</b>', materiality_threshold_pct: 5, use_cached_ai: true, baseline, proposed }
  const submission = demoSnapshots(request).at(-1)
  const pdf = Buffer.from(buildEvidenceReportPdf({ submission_id: submission.submission_id, decision: 'APPROVE', reviewer_name: 'Alex & Sarah', comment: '<img src=x>' }, submission))
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF')
  assert.ok(pdf.toString('latin1').includes('%%EOF'))
  const contents = pdf.toString('latin1')
  for (const heading of ['Overview', 'BOM changes', 'Cost analysis', 'AI and validation review', 'Finance decision', 'Alex & Sarah', '<img src=x>']) assert.ok(contents.includes(heading), heading)
  assert.ok(!contents.includes('<!doctype html>'))
})


test('audit pipeline marks an unperformed investigation skipped and engineering warnings visible', () => {
  const request = { materiality_threshold_pct: 5 }
  const approved = { status: 'APPROVED', request, variance: { cost_delta_pct: 1 }, ai_semantic_result: { status: 'PASS' } }
  assert.deepEqual(evidenceStages(approved).states, ['passed', 'passed', 'passed', 'skipped', 'passed'])
  const rejected = { ...approved, status: 'REJECTED', ai_semantic_result: { status: 'WARN' }, ai_variance_report: { risk_level: 'MEDIUM' } }
  assert.deepEqual(evidenceStages(rejected).states, ['passed', 'warning', 'passed', 'passed', 'blocked'])
})


test('PDF audit export paginates long BOM change tables without dropping rows', () => {
  const baseline = { ...structuredClone(bicycle), children: [] }
  baseline.children = Array.from({ length: 80 }, (_, index) => ({ ...structuredClone(bicycle.children[0]), part_id: `PART-${index}`, part_name: `Component ${index}`, children: [] }))
  const proposed = structuredClone(baseline)
  proposed.children.forEach((part) => part.unit_price += 1)
  const request = { title: 'Large BOM', submitted_by: 'Tester', department: 'Engineering', change_notes: '', materiality_threshold_pct: 5, use_cached_ai: true, baseline, proposed }
  const submission = { submission_id: 'large-audit', status: 'APPROVED', created_at: '2026-12-05T00:00:00Z', request }
  const pdf = Buffer.from(buildEvidenceReportPdf({ submission_id: submission.submission_id, decision: 'APPROVE' }, submission)).toString('latin1')
  assert.ok((pdf.match(/\/Type \/Page\b/g) ?? []).length >= 3)
  assert.ok(pdf.includes('PART-79'))
  assert.ok(pdf.includes('Page 1 of '))
})


test('submission title uses the actual product name and revision without a duplicate prefix', () => {
  for (const revision of ['B', 'Rev B', 'Rev Rev B', 'rev. B']) {
    const request = submissionRequest({ baseline: bicycle, proposed: { ...bicycle, revision }, aiInstructions: '', scenarioId: 'test' }, '5', false)
    assert.equal(request.title, `${bicycle.part_name} · Rev B`)
  }
  const request = submissionRequest({ baseline: bicycle, proposed: { ...bicycle, revision: '' }, aiInstructions: '', scenarioId: 'test' }, '5', false)
  assert.equal(request.title, bicycle.part_name)
})

test('existing audit titles and added components display revisions without duplicate prefixes', () => {
  const legacy = { submission_id: 'legacy', title: 'Bicycle ECO · Rev Rev B' }
  assert.equal(auditSummary(legacy).title, 'Bicycle ECO · Rev B')
  assert.equal(legacy.title, 'Bicycle ECO · Rev Rev B')
  const baseline = { ...structuredClone(bicycle), children: [] }
  const proposed = { ...baseline, children: [{ ...structuredClone(bicycle.children[0]), revision: 'Rev A' }] }
  const changes = evidenceChanges(baseline, proposed)
  assert.ok(changes.some((change) => change.kind === 'Added' && change.after.startsWith('Rev A ·')))
  assert.ok(changes.every((change) => !change.after.includes('Rev Rev')))
})


test('PDF root causes use descriptions and impacts without exposing internal entity identifiers', () => {
  const { baseline, proposed } = scenarios[2]
  const request = { title: 'Root cause report', submitted_by: 'Tester', department: 'Engineering', change_notes: '', materiality_threshold_pct: 5, use_cached_ai: true, baseline, proposed }
  const submission = { ...demoSnapshots(request).at(-1), ai_variance_report: {
    risk_level: 'MEDIUM', root_causes: [
      { entity_id: 'ROOT:labor', description: 'Labor variance', impact: 18.48, impact_pct: 8 },
      { entity_id: 'ROOT:material_price', description: 'Material price variance', impact: -5, impact_pct: -2 },
    ],
  } }
  const contents = Buffer.from(buildEvidenceReportPdf({ submission_id: submission.submission_id, decision: 'APPROVE' }, submission)).toString('latin1')
  for (const value of ['Labor variance', 'Material price variance', '+$18.48', '-$5.00']) assert.ok(contents.includes(value), value)
  assert.ok(!contents.includes('ROOT:labor'))
  assert.ok(!contents.includes('ROOT:material_price'))
})

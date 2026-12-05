import { bicycle, type BomNode } from './everydayProducts'

type ScenarioInfo = {
  id: string
  title: string
  stage: string
  purpose: string
  outcome: string
  tone: 'red' | 'amber' | 'green' | 'blue'
}

function findPart(node: BomNode, id: string): BomNode | undefined {
  if (node.part_id === id) return node
  for (const child of node.children) {
    const match = findPart(child, id)
    if (match) return match
  }
}

function part(node: BomNode, id: string): BomNode {
  const match = findPart(node, id)
  if (!match) throw new Error('Missing bicycle part: ' + id)
  return match
}

function scenario(info: ScenarioInfo, change?: (draft: BomNode) => void) {
  const baseline = structuredClone(bicycle)
  const proposed = structuredClone(baseline)
  proposed.revision = 'B'
  change?.(proposed)
  return { ...info, baseline, proposed }
}

export const scenarios = [
  scenario({
    id: 'bicycle-data-check', title: 'Data check issue', stage: 'Scenario 1 · Data checks',
    purpose: 'Invalid bearing quantity', outcome: 'Expected block', tone: 'red',
  }, (draft) => { part(draft, 'BIKE-BEARING').qty_per = -2 }),
  scenario({
    id: 'bicycle-engineering-check', title: 'Engineering safety issue', stage: 'Scenario 1 · AI engineering',
    purpose: 'Unsafe cardboard frame', outcome: 'Expected safety flag', tone: 'red',
  }, (draft) => {
    part(draft, 'BIKE-FRAME').material_spec =
      'Non-structural cardboard. Display use only. Cannot carry a rider. Proposed for a 100kg rider.'
  }),
  scenario({
    id: 'bicycle-cost-review', title: 'Hidden cost increase', stage: 'Scenario 2 · Full cost',
    purpose: 'Cheaper frame, more labour', outcome: 'Reveal hidden costs', tone: 'amber',
  }, (draft) => {
    part(draft, 'BIKE-FRAME').unit_price = 50
    draft.routing_steps[0].labour_minutes = 60
  }),
  scenario({
    id: 'bicycle-investigation', title: 'Freight cost spike', stage: 'Scenario 3 · AI investigation',
    purpose: 'Explain a freight cost spike', outcome: 'Investigate increase', tone: 'amber',
  }, (draft) => {
    if (!draft.logistics) throw new Error('Missing bicycle logistics')
    draft.logistics.freight_per_shipment = 4000
  }),
  scenario({
    id: 'bicycle-approved', title: 'Routine change', stage: 'All automated checks',
    purpose: 'Routine supplier price update', outcome: 'Expected pass', tone: 'green',
  }, (draft) => { part(draft, 'BIKE-FRAME').unit_price = 55.50 }),
  scenario({
    id: 'bicycle-custom', title: 'Customize your bicycle', stage: 'Your own experiment',
    purpose: 'Choose materials and prices', outcome: 'Start clean', tone: 'blue',
  }),
]

export type Scenario = (typeof scenarios)[number]

export function createScenarioDraft(selected: Scenario) {
  return {
    scenarioId: selected.id,
    baseline: structuredClone(selected.baseline),
    proposed: structuredClone(selected.proposed),
  }
}

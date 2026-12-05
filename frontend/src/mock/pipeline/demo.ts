import type { Decision, Submission, SubmissionRequest } from '@/api/client'
import { estimateCost } from '@/mock/costing/engine'
import { flattenBom } from '@/components/BomBreakdown'

export function demoSnapshots(request: SubmissionRequest): Submission[] {
  const root: Submission = {
    submission_id: 'demo-' + crypto.randomUUID(), created_at: new Date().toISOString(), status: 'QUEUED', request,
  }
  const baseline = estimateCost(request.baseline)
  const proposed = estimateCost(request.proposed)
  const violations = flattenBom(request.proposed)
    .filter((part) => !Number.isFinite(part.qty_per) || part.qty_per < 0)
    .map((part) => ({ part_id: part.part_id, message: part.part_name + ' has an invalid quantity.' }))
  if (baseline === null || proposed === null) {
    return [root, { ...root, status: 'BLOCKED_HARD_RULE', hard_rule_violations: violations.length
      ? violations : [{ message: 'The BOM contains invalid costing inputs.' }] }]
  }
  const hard: Submission = { ...root, status: 'HARD_PASSED', hard_rule_violations: [] }
  const unsafe = flattenBom(request.proposed).find((part) => part.part_id === 'BIKE-FRAME' && /cardboard/i.test(part.material_spec))
  if (unsafe) return [root, hard, { ...hard, status: 'BLOCKED_AI_SEMANTIC',
    ai_semantic_result: { cached: true, passed: false, message: 'The cardboard frame is for display only and cannot carry a rider.' } }]
  const engineering: Submission = { ...hard, status: 'AI_PASSED',
    ai_semantic_result: { cached: true, passed: true, message: 'The cached bicycle checks found no engineering block.' } }
  const delta = proposed - baseline
  const delta_pct = baseline ? delta / baseline * 100 : null
  const material = delta_pct === null ? delta !== 0 : Math.abs(delta_pct) >= request.materiality_threshold_pct
  const costed: Submission = { ...engineering, status: 'COSTED', variance: { baseline_total: baseline, proposed_total: proposed, delta, delta_pct, material } }
  const investigated: Submission = { ...costed, status: 'INVESTIGATED', ai_variance_report: { cached: true,
    message: material ? 'The estimated change meets the materiality threshold. Review the changed cost inputs.' : 'The estimate is below the materiality threshold.' } }
  return [root, hard, engineering, costed, investigated, { ...investigated, status: 'AWAITING_FINANCE' }]
}

export function demoDecision(state: Submission, decision: Decision): Submission {
  return { ...state, status: decision, decision: { decision, decided_at: new Date().toISOString() } }
}

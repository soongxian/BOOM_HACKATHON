import type { FinanceAction, Submission, SubmissionRequest } from '@/api/client'
import { estimateCost } from '@/mock/costing/engine'
import { flattenBom } from '@/utils/productInteraction'

export function demoSnapshots(request: SubmissionRequest): Submission[] {
  const root: Submission = {
    submission_id: 'demo-' + crypto.randomUUID(), created_at: new Date().toISOString(), status: 'QUEUED', request,
  }
  const baseline = estimateCost(request.baseline)
  const proposed = estimateCost(request.proposed)
  const approvedParts = flattenBom(request.baseline)
  const violations = flattenBom(request.proposed)
    .filter((part) => !Number.isFinite(part.qty_per) || part.qty_per < 0)
    .map((part) => {
      const original = approvedParts.find((node) => node.part_id === part.part_id)
      return {
        severity: 'error', rule_id: 'NEGATIVE_QUANTITY', part_id: part.part_id, field: 'qty_per',
        message: part.part_name + ' has an invalid quantity.', current_value: part.qty_per,
        suggested_value: original?.qty_per, suggested_fix: original ? 'Restore the approved quantity.' : undefined,
        patch: original ? { value: original.qty_per } : undefined,
      }
    })
  if (baseline === null || proposed === null) {
    return [root, { ...root, status: 'BLOCKED_HARD_RULE', hard_rule_violations: violations.length
      ? violations : [{ message: 'The BOM contains invalid costing inputs.' }] }]
  }
  const hard: Submission = { ...root, status: 'HARD_PASSED', hard_rule_violations: [] }
  const unsafe = flattenBom(request.proposed).find((part) => part.part_id === 'BIKE-FRAME' && /cardboard/i.test(part.material_spec))
  if (unsafe) return [root, hard, { ...hard, status: 'BLOCKED_AI_SEMANTIC',
    ai_semantic_result: { cached: true, passed: false, findings: [{
      severity: 'critical', rule_id: 'NON_STRUCTURAL_FRAME', part_id: unsafe.part_id, field: 'material_spec',
      current_value: unsafe.material_spec, message: 'The cardboard frame is for display only and cannot carry a rider.',
      suggested_fix: 'Confirm a load-bearing frame specification before submitting.',
    }] } }]
  const engineering: Submission = { ...hard, status: 'AI_PASSED',
    ai_semantic_result: { cached: true, passed: true, message: 'The cached bicycle checks found no engineering block.' } }
  const delta = proposed - baseline
  const delta_pct = baseline ? delta / baseline * 100 : null
  const material = delta_pct === null ? delta !== 0 : Math.abs(delta_pct) >= request.materiality_threshold_pct
  const costed: Submission = { ...engineering, status: 'COSTED', variance: { baseline_total: baseline, proposed_total: proposed, delta, delta_pct, material } }
  const investigated: Submission = { ...costed, status: 'INVESTIGATED', ai_variance_report: { cached: true, mode: 'Offline demo',
    risk_level: material ? 'Review required' : 'Low',
    executive_summary: material ? 'The estimated change meets the materiality threshold. Review the changed cost inputs.' : 'The estimate is below the materiality threshold.',
  } }
  return [root, hard, engineering, costed, investigated, { ...investigated, status: 'AWAITING_FINANCE' }]
}

export function demoDecision(state: Submission, decision: FinanceAction): Submission {
  return { ...state, status: decision.action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
    decision: { ...decision, decided_at: new Date().toISOString() } }
}

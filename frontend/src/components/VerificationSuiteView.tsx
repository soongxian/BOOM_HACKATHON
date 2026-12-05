import { useState } from 'react'
import { Badge, Button, Card } from '@/components/ui'
import { estimateCost } from '@/mock/costing/engine'
import { calculateBridge } from '@/mock/costing/bridge'
import { scenarios } from '@/mock/data/scenarios'
import { demoSnapshots } from '@/mock/pipeline/demo'
import { submissionRequest } from '@/api/adapter'
import { resolvePatch } from '@/utils/analysisPatches'

function runChecks() {
  const rounds = (value: number | null) => value === null ? null : Number(value.toFixed(2))
  const checks: { name: string; expected: string | number; read: () => unknown }[] = [
    { name: 'Approved bicycle cost', expected: 235.55, read: () => rounds(estimateCost(scenarios[0].baseline)) },
    { name: 'Hidden cost estimate', expected: 249.03, read: () => rounds(estimateCost(scenarios[2].proposed)) },
    { name: 'Freight estimate', expected: 273.55, read: () => rounds(estimateCost(scenarios[3].proposed)) },
    { name: 'Routine change estimate', expected: 236.05, read: () => rounds(estimateCost(scenarios[4].proposed)) },
    { name: 'Custom estimate', expected: 235.55, read: () => rounds(estimateCost(scenarios[5].proposed)) },
    { name: 'Negative quantity guard', expected: 'BLOCKED_HARD_RULE', read: () => status(0) },
    { name: 'Cardboard frame guard', expected: 'BLOCKED_AI_SEMANTIC', read: () => status(1) },
    { name: 'Routine change waits for Finance', expected: 'AWAITING_FINANCE', read: () => status(4) },
    { name: 'Hidden cost bridge reconciles', expected: 0, read: () =>
      rounds(calculateBridge(scenarios[2].baseline, scenarios[2].proposed)?.breakdown.reconciliation_residual ?? null) },
    { name: 'Routing patch targets only hub operation 10', expected: '3 / 5 / 18', read: () => {
      const root = scenarios[5].proposed
      const patch = resolvePatch(root, { entity_id: 'BIKE-HUB', op_seq: 10, field: 'run_time_min', patch: { value: 3 } })
      const changed = patch?.apply(root)
      const wheel = changed?.children[1]
      return [wheel?.children[3].routing_steps[0].labour_minutes, wheel?.routing_steps[0].labour_minutes, root.routing_steps[0].labour_minutes].join(' / ')
    } },
  ]
  function status(index: number) {
    const scenario = scenarios[index]
    return demoSnapshots(submissionRequest({ ...scenario, scenarioId: scenario.id, aiInstructions: '' }, '5', true)).at(-1)?.status
  }
  return checks.map(({ name, expected, read }) => {
    let actual: unknown
    try { actual = read() } catch (error) { actual = error instanceof Error ? error.message : String(error) }
    return { name, expected, actual, passed: actual === expected }
  })
}

export default function VerificationSuiteView() {
  const [results, setResults] = useState(runChecks)
  const passed = results.filter((item) => item.passed).length
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Verification Suite</h1>
        <Button onClick={() => setResults(runChecks())}>Run verification</Button>
      </div>
      <p className="text-sm text-product">Local fixture checks for costing, validation, and proposal patches.</p>
      <div className="flex flex-wrap gap-2" role="status">
        <Badge>Total: {results.length}</Badge><Badge className="bg-green-50 text-green-800">Passed: {passed}</Badge>
        <Badge className={passed < results.length ? 'bg-red-50 text-red-800' : ''}>Failed: {results.length - passed}</Badge>
      </div>
      <div className="overflow-auto">
        <table className="w-full text-left text-xs">
          <thead><tr className="border-b border-line"><th>Check</th><th>Expected</th><th>Actual</th><th>Result</th></tr></thead>
          <tbody>{results.map((row) => <tr className="border-b border-line" key={row.name}>
            <th className="py-2 font-medium">{row.name}</th><td className="font-mono">{String(row.expected)}</td>
            <td className="font-mono">{String(row.actual)}</td><td className={row.passed ? 'text-green-800' : 'text-red-800'}>{row.passed ? 'Passed' : 'Failed'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </Card>
  )
}

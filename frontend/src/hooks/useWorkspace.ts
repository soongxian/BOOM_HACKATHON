import { useEffect, useRef, useState } from 'react'
import { api, errorMessage, isConflict, socketUrl, unreachable, type AuditEntry, type CatalogScenario, type FinanceAction, type Status, type Submission } from '@/api/client'
import { applyPatches, label, type DraftPatch } from '@/utils/analysisPatches'
import { reviewChanges } from '@/utils/changeReview'
import { acceptSnapshot, isProcessingComplete, isTerminal, readFrame, snapshot, submissionRequest } from '@/api/adapter'
import { demoDecision, demoSnapshots } from '@/mock/pipeline/demo'
import { createScenarioDraft, scenarios, type Scenario } from '@/mock/data/scenarios'
import type { CostingRequest } from '@/components/SubmissionInputFlow'
import type { BomNode } from '@/mock/data/everydayProducts'

const custom = scenarios.find(({ id }) => id === 'bicycle-custom')!
type Connection = 'Connecting' | 'WebSocket' | 'Polling' | 'Complete' | 'Offline demo' | 'Disconnected'
type Backend = 'Checking API' | 'API available' | 'Offline demo' | 'API error'

export function useWorkspace() {
  const [backend, setBackend] = useState<Backend>('Checking API')
  const [catalog, setCatalog] = useState<CatalogScenario[]>([])
  const [draft, setDraft] = useState<ReturnType<typeof createScenarioDraft> | null>(null)
  const [submission, setSubmission] = useState<Submission | null>(null)
  const [connection, setConnection] = useState<Connection>('Disconnected')
  const [lastProgress, setLastProgress] = useState<Status>()
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [loadingScenario, setLoadingScenario] = useState(false)
  const [deciding, setDeciding] = useState(false)
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditError, setAuditError] = useState('')
  const [mutations, setMutations] = useState<string[]>([])
  const [mutating, setMutating] = useState(false)
  const [demoAudit, setDemoAudit] = useState<AuditEntry[]>([])
  const [requested, setRequested] = useState(false)
  const active = useRef<AbortController | null>(null)
  const scenarioRequest = useRef<AbortController | null>(null)
  const auditRequest = useRef<AbortController | null>(null)
  const mutationRequest = useRef<AbortController | null>(null)
  const retry = useRef<CostingRequest | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        await api.health(controller.signal)
        if (controller.signal.aborted) return
        setBackend('API available')
        const items = await api.scenarios(controller.signal)
        if (controller.signal.aborted) return
        if (!Array.isArray(items)) throw new Error('The API returned an invalid scenario catalog.')
        setCatalog(items)
      } catch (failure) {
        if (controller.signal.aborted) return
        setBackend(unreachable(failure) ? 'Offline demo' : 'API error')
        if (!unreachable(failure)) setError(errorMessage(failure))
      }
    }
    void load()
    return () => {
      controller.abort()
      active.current?.abort()
      scenarioRequest.current?.abort()
      auditRequest.current?.abort()
      mutationRequest.current?.abort()
    }
  }, [])

  async function selectScenario(scenario: Scenario) {
    setMutations([])
    scenarioRequest.current?.abort()
    const controller = new AbortController()
    scenarioRequest.current = controller
    setError('')
    if (backend !== 'API available' || scenario.baseline && scenario.proposed &&
      catalog.some((item) => (item.id ?? item.scenario_id) === scenario.id && item.baseline && item.proposed)) {
      setDraft(createScenarioDraft(scenario))
      setLoadingScenario(false)
      return
    }
    setLoadingScenario(true)
    try {
      const pair = await api.mutate(scenario.id, controller.signal)
      if (controller.signal.aborted) return
      if (!pair?.baseline || !pair?.proposed) throw new Error('The API returned an invalid scenario pair.')
      setDraft({ scenarioId: scenario.id, baseline: structuredClone(pair.baseline), proposed: structuredClone(pair.proposed) })
    } catch (failure) {
      if (controller.signal.aborted) return
      if (unreachable(failure)) {
        setBackend('Offline demo')
        const local = scenarios.find(({ id }) => id === scenario.id)
        if (local) setDraft(createScenarioDraft(local))
        else setError('That API scenario is unavailable offline.')
      } else setError(errorMessage(failure))
    } finally {
      if (!controller.signal.aborted) setLoadingScenario(false)
    }
  }

  function updateDraft(update: (root: BomNode) => BomNode) {
    scenarioRequest.current?.abort()
    setLoadingScenario(false)
    setDraft((current) => {
      const working = current ?? createScenarioDraft(custom)
      return { ...working, proposed: update(working.proposed) }
    })
  }

  function importPair(baseline: BomNode, proposed: BomNode) {
    active.current?.abort()
    scenarioRequest.current?.abort()
    mutationRequest.current?.abort()
    retry.current = null
    setDraft({ scenarioId: 'erp-import', baseline, proposed })
    setSubmission(null)
    setRequested(false)
    setConnection('Disconnected')
    setLastProgress(undefined)
    setError('')
    setRunning(false)
    setDeciding(false)
    setLoadingScenario(false)
    setMutating(false)
    setMutations([])
  }

  function track(initial: Submission, url: string | undefined, controller: AbortController) {
    const id = initial.submission_id
    let latest = initial
    let socket: WebSocket | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let polling = false
    let stopped = false
    const { signal } = controller
    function cleanup() {
      if (stopped) return
      stopped = true
      signal.removeEventListener('abort', cleanup)
      clearTimeout(timer)
      if (socket) {
        socket.onclose = socket.onerror = socket.onmessage = socket.onopen = null
        socket.close()
      }
    }
    function receive(state: Submission) {
      if (stopped || signal.aborted) return
      const accepted = acceptSnapshot(latest, state)
      if (accepted === latest) return
      latest = accepted
      setSubmission((current) => acceptSnapshot(current, state))
      if (!isTerminal(state.status)) setLastProgress(state.status)
      if (state.status === 'FAILED') setError(typeof state.error === 'string' ? state.error : 'The pipeline failed.')
      if (isProcessingComplete(state.status)) {
        setConnection('Complete')
        cleanup()
      }
    }
    async function poll() {
      if (stopped || signal.aborted) return
      try {
        const state = snapshot(await api.submission(id, signal), id)
        if (stopped || signal.aborted) return
        if (!state) throw new Error('The API returned an invalid submission snapshot.')
        receive(state)
        if (!stopped) timer = setTimeout(poll, 900)
      } catch (failure) {
        if (stopped || signal.aborted) return
        setConnection('Disconnected')
        setError(errorMessage(failure))
        cleanup()
      }
    }
    function fallback() {
      if (stopped || polling || signal.aborted) return
      polling = true
      clearTimeout(timer)
      socket?.close()
      setConnection('Polling')
      void poll()
    }
    signal.addEventListener('abort', cleanup, { once: true })
    try {
      socket = new WebSocket(socketUrl(id, url))
      timer = setTimeout(fallback, 4500)
      socket.onopen = () => {
        if (stopped || polling || signal.aborted) return
        // Only the connection handshake has a timeout; AI stages may be quiet for longer.
        clearTimeout(timer)
        setConnection('WebSocket')
      }
      socket.onmessage = (event) => {
        if (stopped || polling || signal.aborted || typeof event.data !== 'string') return
        const state = readFrame(event.data, id)
        if (!state) return
        receive(state)
      }
      socket.onclose = socket.onerror = fallback
    } catch {
      fallback()
    }
  }

  async function run(input: CostingRequest, threshold: string, cached = false, keepMutations = false) {
    mutationRequest.current?.abort()
    setMutating(false)
    if (!keepMutations) setMutations([])
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    retry.current = input
    setRequested(true)
    setSubmission(null)
    setLastProgress(undefined)
    setError('')
    setRunning(true)
    setDeciding(false)
    setConnection('Connecting')
    try {
      const request = submissionRequest(input, threshold, cached)
      try {
        const result = await api.submit(request, signal)
        if (signal.aborted) return
        if (typeof result?.submission_id !== 'string' || !result.submission_id) throw new Error('The API did not return a submission ID.')
        setBackend('API available')
        const initial: Submission = { submission_id: result.submission_id, created_at: new Date().toISOString(), status: 'QUEUED', request }
        setSubmission(initial)
        track(initial, result.ws_url, controller)
      } catch (failure) {
        if (signal.aborted) return
        if (!unreachable(failure)) throw failure
        setBackend('Offline demo')
        setConnection('Offline demo')
        const frames = demoSnapshots({ ...request, use_cached_ai: true })
        frames.forEach((state, index) => {
          const apply = () => {
            if (signal.aborted) return
            setSubmission(state)
            if (!isTerminal(state.status)) setLastProgress(state.status)
          }
          if (!index) apply()
          else {
            const timer = setTimeout(apply, index * 380)
            signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
          }
        })
      }
    } catch (failure) {
      if (!signal.aborted) {
        setError(errorMessage(failure))
        setConnection('Disconnected')
      }
    } finally {
      if (!signal.aborted) setRunning(false)
    }
  }

  async function applyAnalysisPatches(patches: DraftPatch[], threshold: string) {
    if (!submission || !retry.current || running || deciding || mutating || !patches.length) return
    const { baseline, proposed, change_notes, use_cached_ai } = submission.request
    const next = applyPatches(proposed, patches)
    const input = { ...retry.current, baseline, proposed: next, aiInstructions: change_notes }
    setDraft({ scenarioId: input.scenarioId, baseline, proposed: next })
    await run(input, threshold, use_cached_ai, true)
  }

  async function injectChanges(threshold: string) {
    if (!submission || !retry.current || running || deciding || mutating) return
    const controller = new AbortController()
    mutationRequest.current?.abort()
    mutationRequest.current = controller
    const { signal } = controller
    const { baseline, proposed, change_notes, use_cached_ai } = submission.request
    const input = retry.current
    setMutating(true)
    setError('')
    try {
      let pair
      if (connection === 'Offline demo') {
        const available = scenarios.flatMap((scenario) => {
          const differences = new Set(reviewChanges(scenario.baseline, scenario.proposed).map(({ id }) => id))
          return reviewChanges(scenario.proposed, proposed).filter(({ id }) => differences.has(id))
        })
        if (!available.length) throw new Error('No more local mutations are available for this draft.')
        const change = available[Math.floor(Math.random() * available.length)]
        pair = { baseline, proposed: change.undo(proposed), mutations: [change.entity + ' · ' + change.label] }
      } else {
        pair = await api.inject(input.scenarioId, { baseline, proposed }, signal)
      }
      if (signal.aborted) return
      if (!pair?.proposed) throw new Error('No proposed BOM was returned for the mutation.')
      const descriptions = Array.isArray(pair.mutations) ? pair.mutations.map(label).filter(Boolean) : []
      setMutations(descriptions.length ? descriptions : ['Random changes applied to the proposal.'])
      setDraft({ scenarioId: input.scenarioId, baseline, proposed: pair.proposed })
      await run({ ...input, baseline, proposed: pair.proposed, aiInstructions: change_notes }, threshold, use_cached_ai, true)
    } catch (failure) {
      if (!signal.aborted) setError(errorMessage(failure))
    } finally {
      if (!signal.aborted) setMutating(false)
    }
  }

  async function decide(decision: FinanceAction) {
    if (!submission || submission.status !== 'AWAITING_FINANCE' || deciding) return
    const signal = active.current?.signal
    const current = submission
    setDeciding(true)
    setError('')
    try {
      if (connection === 'Offline demo') {
        const next = demoDecision(current, decision)
        setSubmission(next)
        setDemoAudit((entries) => [{
          submission_id: next.submission_id, created_at: new Date().toISOString(), status: next.status,
          title: next.request.title, decision: next.decision, evidence: next,
        }, ...entries])
      } else {
        const next = snapshot(await api.decide(current.submission_id, decision, signal), current.submission_id)
        if (signal?.aborted) return
        if (!next) throw new Error('The API returned an invalid decision snapshot.')
        if (isTerminal(next.status)) active.current?.abort()
        setSubmission((state) => acceptSnapshot(state, next))
        void loadAudit()
      }
    } catch (failure) {
      if (signal?.aborted) return
      if (isConflict(failure)) {
        setError('A Finance decision was already recorded or the submission changed. The latest state is being checked.')
        try {
          const latest = snapshot(await api.submission(current.submission_id, signal), current.submission_id)
          if (!signal?.aborted && latest) {
            setSubmission((state) => acceptSnapshot(state, latest))
            if (isTerminal(latest.status)) active.current?.abort()
            setError('The Finance decision conflicted. The latest submission is shown below.')
            void loadAudit()
          } else if (!signal?.aborted) setError('The Finance decision conflicted and the API returned no valid submission.')
        } catch {
          if (!signal?.aborted) setError('The Finance decision conflicted and the latest state could not be loaded.')
        }
      } else setError(errorMessage(failure))
    } finally {
      if (active.current?.signal === signal) setDeciding(false)
    }
  }

  async function loadAudit() {
    auditRequest.current?.abort()
    setAuditError('')
    setAuditLoading(false)
    if (backend === 'Offline demo') return
    const controller = new AbortController()
    auditRequest.current = controller
    setAuditLoading(true)
    try {
      const entries = await api.audit(controller.signal)
      if (!controller.signal.aborted) {
        if (!Array.isArray(entries)) throw new Error('The API returned an invalid audit log.')
        setAudit(entries)
      }
    } catch (failure) {
      if (!controller.signal.aborted) setAuditError(errorMessage(failure))
    } finally {
      if (!controller.signal.aborted) setAuditLoading(false)
    }
  }

  function reset() {
    active.current?.abort()
    scenarioRequest.current?.abort()
    auditRequest.current?.abort()
    mutationRequest.current?.abort()
    retry.current = null
    setRequested(false)
    setSubmission(null)
    setDraft(null)
    setError('')
    setConnection('Disconnected')
    setLastProgress(undefined)
    setRunning(false)
    setDeciding(false)
    setLoadingScenario(false)
    setDemoAudit([])
    setAuditLoading(false)
    setAuditError('')
    setMutations([])
    setMutating(false)
  }

  const cards: Scenario[] = backend === 'API available' && catalog.length ? catalog.flatMap((item) => {
    const id = item.id ?? item.scenario_id
    if (!id) return []
    const local = scenarios.find((scenario) => scenario.id === id)
    return [{
      ...(local ?? { ...custom, stage: 'API scenario', purpose: 'Load the approved and proposed BOM', outcome: 'API', tone: 'blue' as const }),
      id, title: item.title ?? item.name ?? local?.title ?? id,
      baseline: item.baseline ?? local?.baseline ?? custom.baseline,
      proposed: item.proposed ?? local?.proposed ?? custom.proposed,
    }]
  }) : scenarios

  return {
    backend, cards, draft, selectScenario, loadingScenario, updateDraft, importPair, requested, submission,
    connection, lastProgress, error, running, deciding, decide, run, reset, loadAudit,
    audit: [...demoAudit, ...audit], auditLoading, auditError, mutations, mutating, injectChanges, applyAnalysisPatches,
    canRetry: Boolean(retry.current) && !running && !deciding && !mutating,
    retryCached: (threshold: string) => { if (retry.current) void run(retry.current, threshold, true, true) },
  }
}

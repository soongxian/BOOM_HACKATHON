import { useState } from 'react'
import { ClipboardCheck, FlaskConical, Layers3, Menu, RotateCcw, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Badge, Button, Card, Input, Label } from '@/components/ui'
import SubmissionInputFlow, { type CostingRequest } from '@/components/SubmissionInputFlow'
import PipelineAnalysis from '@/components/PipelineAnalysis'
import { useWorkspace } from '@/hooks/useWorkspace'

const views = [
  { name: 'Workbench', icon: Layers3 },
  { name: 'Finance Audit Log', icon: ClipboardCheck },
  { name: 'Verification Suite', icon: FlaskConical },
] as const

type View = (typeof views)[number]['name']

const placeholder = {
  'Finance Audit Log': 'Finance sign-off records will appear here.',
  'Verification Suite': 'Verification checks and their results will appear here.',
} as const

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <rect x=".5" y=".5" width="27" height="27" rx="7" fill="white" stroke="#DFE5EF" />
        <path d="M8 10h12v9" stroke="#1D4ED8" strokeWidth="1.5" />
        <rect x="5" y="7" width="6" height="6" rx="1" fill="#0F172A" />
        <rect x="17" y="7" width="6" height="6" rx="1" fill="#1D4ED8" />
        <rect x="17" y="16" width="6" height="6" rx="1" fill="#1D4ED8" />
      </svg>
      <div>
        <div className="font-heading text-lg leading-tight font-bold tracking-tight">BOOM</div>
        <div className="text-xs text-muted">ECO Costing &amp; AI Gate</div>
      </div>
    </div>
  )
}

export default function App() {
  const [view, setView] = useState<View>('Workbench')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [threshold, setThreshold] = useState('5')
  const workspace = useWorkspace()
  const [workbenchTab, setWorkbenchTab] = useState<'configure' | 'results'>('configure')
  async function submitCosting(request: CostingRequest) {
    setWorkbenchTab('results')
    window.scrollTo({ top: 0 })
    await workspace.run(request, threshold)
  }

  function navigate(nextView: View) {
    setView(nextView)
    setDrawerOpen(false)
    if (nextView === 'Finance Audit Log') void workspace.loadAudit()
  }

  function resetSession() {
    setThreshold('5')
    workspace.reset()
    setWorkbenchTab('configure')
    navigate('Workbench')
  }

  function sidebar(prefix: string) {
    const thresholdId = `${prefix}-threshold`
    return (
      <div className="flex min-h-full flex-col gap-6 p-4">
        <Brand />
        <nav aria-label="Main navigation" className="grid gap-1">
          {views.map(({ name, icon: Icon }) => (
            <Button key={name} variant="ghost" aria-current={view === name ? 'page' : undefined}
              className={`justify-start ${view === name ? 'bg-blue-50 text-accent hover:bg-blue-50' : ''}`}
              onClick={() => navigate(name)}>
              <Icon size={16} aria-hidden="true" />
              {name}
            </Button>
          ))}
        </nav>
        <div className="mt-auto grid gap-3 border-t border-line pt-4">
          <div className="grid gap-1.5">
            <Label htmlFor={thresholdId}>Materiality threshold</Label>
            <div className="relative">
              <Input id={thresholdId} type="number" min={0} max={100} step="any" value={threshold}
                className="pr-9 tabular-nums" onChange={(event) => setThreshold(event.target.value)} />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">%</span>
            </div>
          </div>
          <Button className="justify-start" onClick={() => navigate('Verification Suite')}>
            <FlaskConical size={16} aria-hidden="true" /> Open verification
          </Button>
          <Button className="justify-start" variant="ghost" onClick={resetSession}>
            <RotateCcw size={16} aria-hidden="true" /> Reset session
          </Button>
        </div>
      </div>
    )
  }

  return (
    <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
      <div className="lg:grid lg:grid-cols-[252px_minmax(0,1fr)] lg:gap-2 lg:p-2">
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-line bg-white lg:block">
          {sidebar('desktop')}
        </aside>
        <div className="min-h-dvh min-w-0 rounded-xl border border-line bg-white lg:min-h-[calc(100dvh-1rem)]">
          <header className="sticky top-0 z-10 flex h-14 items-center gap-3 rounded-t-xl border-b border-line bg-white px-4 lg:px-6">
            <Dialog.Trigger asChild>
              <Button className="shrink-0 px-2.5 lg:hidden" aria-label="Open navigation">
                <Menu size={18} aria-hidden="true" />
              </Button>
            </Dialog.Trigger>
            <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs">
              <span className="text-muted">BOOM ECO Workbench</span>
              <span aria-hidden="true" className="text-muted">/</span>
              <span aria-current="page" className="font-medium">{view}</span>
            </nav>
          </header>
          <main className="mx-auto max-w-[1440px] space-y-4 p-4 lg:p-6">
            {workspace.backend === 'Offline demo' && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-product" role="status">
                <Badge className="border-amber-200 bg-amber-50 text-amber-800">Offline demo</Badge>
                Using local scenarios, costing, and cached review results.
              </div>
            )}
            {workspace.error && (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <span>{workspace.error}</span>
                {workbenchTab === 'results' && workspace.canRetry && <Button onClick={() => workspace.retryCached(threshold)}>Retry Cached Mode</Button>}
              </div>
            )}
            {view === 'Workbench' ? (
              <>
                <div aria-label="Workbench views" role="group" className="inline-flex flex-wrap gap-1 rounded-lg border border-line bg-frame p-1">
                  <Button variant={workbenchTab === 'configure' ? 'outline' : 'ghost'}
                    aria-pressed={workbenchTab === 'configure'} onClick={() => setWorkbenchTab('configure')}>
                    1. Configure product
                  </Button>
                  <Button variant={workbenchTab === 'results' ? 'outline' : 'ghost'}
                    aria-pressed={workbenchTab === 'results'} disabled={!workspace.requested} onClick={() => setWorkbenchTab('results')}>
                    2. Review &amp; results
                  </Button>
                </div>
                {workbenchTab === 'configure' ? (
                  <SubmissionInputFlow draft={workspace.draft} scenarios={workspace.cards} loadingScenario={workspace.loadingScenario}
                    onSelect={workspace.selectScenario} onUpdate={workspace.updateDraft} onRun={submitCosting} />
                ) : (
                  <PipelineAnalysis submission={workspace.submission} connection={workspace.connection} lastProgress={workspace.lastProgress}
                    running={workspace.running} deciding={workspace.deciding} onDecision={(decision) => void workspace.decide(decision)} />
                )}
              </>
            ) : (
              <Card>
                <h1 className="text-2xl font-bold">{view}</h1>
                {view === 'Finance Audit Log' && workspace.audit.length ? (
                  <ul className="mt-3 divide-y divide-line">
                    {workspace.audit.map((entry, index) => (
                      <li className="flex flex-wrap gap-2 py-2 text-sm" key={index}>
                        <span className="break-all font-mono">{entry.submission_id ?? 'Submission'}</span>
                        <span>{entry.status ?? (typeof entry.decision === 'string' ? entry.decision : 'Decision recorded')}</span>
                        {entry.submission_id?.startsWith('demo-') && <Badge>Offline demo</Badge>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-muted">{placeholder[view]}</p>}
              </Card>
            )}
          </main>
        </div>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-slate-950/35 lg:hidden" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-30 w-[260px] max-w-full overflow-y-auto border-r border-line bg-white shadow-lg lg:hidden">
          <Dialog.Title className="sr-only">Navigation</Dialog.Title>
          <Dialog.Close asChild>
            <Button variant="ghost" className="absolute top-3 right-2 px-2" aria-label="Close navigation">
              <X size={16} aria-hidden="true" />
            </Button>
          </Dialog.Close>
          {sidebar('mobile')}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

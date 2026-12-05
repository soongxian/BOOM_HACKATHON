import { useState } from 'react'
import { ChevronLeft, ChevronRight, ClipboardCheck, Layers3, Menu, RotateCcw, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Badge, Button, Input, Label } from '@/components/ui'
import SubmissionInputFlow, { type CostingRequest } from '@/components/SubmissionInputFlow'
import PipelineAnalysis from '@/components/PipelineAnalysis'
import FinanceAuditLog from '@/components/FinanceAuditLog'
import { useWorkspace } from '@/hooks/useWorkspace'

const views = [
  { name: 'Workbench', icon: Layers3 },
  { name: 'Finance Audit Log', icon: ClipboardCheck },
] as const

type View = (typeof views)[number]['name']

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <rect x=".5" y=".5" width="27" height="27" rx="7" fill="white" stroke="#DFE5EF" />
        <path d="M8 10h12v9" stroke="#1D4ED8" strokeWidth="1.5" />
        <rect x="5" y="7" width="6" height="6" rx="1" fill="#0F172A" />
        <rect x="17" y="7" width="6" height="6" rx="1" fill="#1D4ED8" />
        <rect x="17" y="16" width="6" height="6" rx="1" fill="#1D4ED8" />
      </svg>
      {!compact && <div>
        <div className="font-heading text-lg leading-tight font-bold tracking-tight">BOOM</div>
        <div className="text-xs text-muted">ECO Costing &amp; AI Gate</div>
      </div>}
    </div>
  )
}

export default function App() {
  const [view, setView] = useState<View>('Workbench')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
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
    const collapsed = prefix === 'desktop' && sidebarCollapsed
    return (
      <div className={`flex min-h-full flex-col gap-6 ${collapsed ? 'items-center p-2' : 'p-4'}`}>
        <div className={`flex w-full items-center ${collapsed ? 'flex-col gap-2' : 'justify-between'}`}>
          <Brand compact={collapsed} />
          {prefix === 'desktop' && <Button variant="ghost" className="shrink-0 px-2" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setSidebarCollapsed(!collapsed)}>
            {collapsed ? <ChevronRight size={18} aria-hidden="true" /> : <ChevronLeft size={18} aria-hidden="true" />}
          </Button>}
        </div>
        <nav aria-label="Main navigation" className="grid gap-1">
          {views.map(({ name, icon: Icon }) => (
            <Button key={name} variant="ghost" aria-current={view === name ? 'page' : undefined}
              title={collapsed ? name : undefined} aria-label={collapsed ? name : undefined}
              className={`justify-start ${collapsed ? 'px-2.5' : ''} ${view === name ? 'bg-blue-50 text-accent hover:bg-blue-50' : ''}`}
              onClick={() => navigate(name)}>
              <Icon size={16} aria-hidden="true" />
              {!collapsed && name}
            </Button>
          ))}
        </nav>
        {workspace.backend === 'Offline demo' && !collapsed && (
          <Badge className="w-fit border-amber-200 bg-amber-50 text-amber-800">Offline demo</Badge>
        )}
        {!collapsed && <div className="mt-auto grid w-full gap-3 border-t border-line pt-4">
          <div className="grid gap-1.5">
            <Label htmlFor={thresholdId}>Materiality threshold</Label>
            <div className="relative">
              <Input id={thresholdId} type="number" min={0} max={100} step="any" value={threshold}
                className="pr-9 tabular-nums" onChange={(event) => setThreshold(event.target.value)} />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">%</span>
            </div>
            <input type="range" min={0} max={100} step={1} value={Math.min(100, Math.max(0, Number(threshold) || 0))}
              aria-label="Materiality threshold slider" className="w-full accent-accent"
              onChange={(event) => setThreshold(event.target.value)} />
          </div>
          <Button className="justify-start" variant="ghost" onClick={resetSession}>
            <RotateCcw size={16} aria-hidden="true" /> Reset session
          </Button>
        </div>}
      </div>
    )
  }

  return (
    <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
      <div className={`lg:grid lg:gap-2 lg:p-2 ${sidebarCollapsed ? 'lg:grid-cols-[64px_minmax(0,1fr)]' : 'lg:grid-cols-[252px_minmax(0,1fr)]'}`}>
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-line bg-white lg:block">
          {sidebar('desktop')}
        </aside>
        <div className="min-h-dvh min-w-0 rounded-xl border border-line bg-white lg:min-h-[calc(100dvh-1rem)]">
          <header className="sticky top-0 z-50 flex h-14 items-center gap-3 rounded-t-xl border-b border-line bg-white px-4 lg:px-6">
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
                    onSelect={workspace.selectScenario} onUpdate={workspace.updateDraft}
                    onImport={workspace.importPair} onRun={submitCosting}
                    pipelineRunning={workspace.running || Boolean(workspace.submission &&
                      ['QUEUED', 'HARD_PASSED', 'AI_PASSED', 'COSTED', 'INVESTIGATED'].includes(workspace.submission.status))} />
                ) : (
                  <PipelineAnalysis submission={workspace.submission} connection={workspace.connection} lastProgress={workspace.lastProgress}
                    running={workspace.running} deciding={workspace.deciding} mutating={workspace.mutating} mutations={workspace.mutations}
                    onDecision={(decision) => void workspace.decide(decision)}
                    onBack={() => { setWorkbenchTab('configure'); window.scrollTo({ top: 0 }) }}
                    onRandomise={() => { window.scrollTo({ top: 0 }); void workspace.injectChanges(threshold) }}
                    onApply={(patches) => { window.scrollTo({ top: 0 }); void workspace.applyAnalysisPatches(patches, threshold) }} />
                )}
              </>
            ) : (
              <FinanceAuditLog entries={workspace.audit} loading={workspace.auditLoading} error={workspace.auditError}
                onRefresh={() => void workspace.loadAudit()} />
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

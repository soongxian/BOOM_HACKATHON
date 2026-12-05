import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Badge, Button, Input, Label } from '@/components/ui'
import type { FinanceAction, Submission } from '@/api/client'
import { label, record } from '@/utils/analysisPatches'

export default function FinanceDecisionBar({ submission, busy, onDecision }: {
  submission: Submission
  busy: boolean
  onDecision: (action: FinanceAction) => void
}) {
  const [open, setOpen] = useState(false)
  const [actor, setActor] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const completed = submission.status === 'APPROVED' || submission.status === 'REJECTED'
  const enabled = submission.status === 'AWAITING_FINANCE' && !busy
  const decision = record(submission.decision)

  useEffect(() => { if (completed) setOpen(false) }, [completed])

  function decide(action: FinanceAction['action']) {
    if (!enabled) return
    if (!actor.trim()) {
      setError('Enter the reviewer name before recording a decision.')
      return
    }
    setError('')
    onDecision({ action, actor: actor.trim(), ...(comment.trim() ? { comment: comment.trim() } : {}) })
  }

  if (completed) return <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
    <span className="font-semibold">Finance sign-off</span>
    <Badge className={submission.status === 'APPROVED' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}>
      {submission.status === 'APPROVED' ? 'Approved' : 'Rejected'}
    </Badge>
    {label(decision.actor) && <span>{label(decision.actor)}</span>}
  </div>

  return <Dialog.Root open={open} onOpenChange={(value) => { if (!busy) { setOpen(value); setError('') } }}>
    <Dialog.Trigger asChild><Button variant="primary" disabled={!enabled}>Finance sign-off</Button></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-30 bg-slate-950/40" />
      <Dialog.Content className="fixed inset-x-3 top-1/2 z-40 mx-auto max-h-[calc(100dvh-24px)] max-w-lg -translate-y-1/2 overflow-auto rounded-xl border border-line bg-white p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div><Dialog.Title className="font-heading text-xl font-bold">Finance sign-off</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-product">Review the proposal and record a decision.</Dialog.Description></div>
          <Dialog.Close asChild><Button variant="ghost" aria-label="Close Finance sign-off" disabled={busy}><X size={18} aria-hidden="true" /></Button></Dialog.Close>
        </div>
        <div className="mt-5 grid gap-3">
          <div className="grid gap-1"><Label htmlFor="finance-actor">Reviewer</Label>
            <Input id="finance-actor" required value={actor} disabled={busy} aria-invalid={Boolean(error)}
              onChange={(event) => { setActor(event.target.value); setError('') }} />
          </div>
          <div className="grid gap-1"><Label htmlFor="finance-comment">Comment (optional)</Label>
            <Input id="finance-comment" value={comment} disabled={busy} onChange={(event) => setComment(event.target.value)} />
          </div>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button disabled={!enabled} variant="primary" onClick={() => decide('APPROVE')}>Approve</Button>
          <Button disabled={!enabled} onClick={() => decide('REJECT')}>Reject</Button>
          {busy && <p role="status" className="self-center text-xs text-product">Recording decision…</p>}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

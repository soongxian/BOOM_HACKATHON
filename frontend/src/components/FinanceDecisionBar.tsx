import { useState } from 'react'
import { Badge, Button, Card, Input, Label } from '@/components/ui'
import type { FinanceAction, Submission } from '@/api/client'
import { label, record } from '@/utils/analysisPatches'

export default function FinanceDecisionBar({ submission, busy, onDecision }: {
  submission: Submission
  busy: boolean
  onDecision: (action: FinanceAction) => void
}) {
  const [actor, setActor] = useState('')
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const completed = submission.status === 'APPROVED' || submission.status === 'REJECTED'
  const enabled = submission.status === 'AWAITING_FINANCE' && !busy
  const decision = record(submission.decision)

  function decide(action: FinanceAction['action']) {
    if (!enabled) return
    if (!actor.trim()) {
      setError('Enter the reviewer name before recording a decision.')
      return
    }
    setError('')
    onDecision({ action, actor: actor.trim(), ...(comment.trim() ? { comment: comment.trim() } : {}) })
  }

  return (
    <Card className="space-y-3">
      <h2 className="text-xl font-bold">Finance sign-off</h2>
      {completed ? (
        <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
          <Badge className={submission.status === 'APPROVED' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}>
            {submission.status === 'APPROVED' ? 'Approved' : 'Rejected'}
          </Badge>
          {label(decision.actor) && <span>{label(decision.actor)}</span>}
          {label(decision.comment) && <span>{label(decision.comment)}</span>}
        </div>
      ) : submission.status === 'AWAITING_FINANCE' ? (
        <>
          <p className="text-sm text-product">Awaiting Finance sign-off</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1"><Label htmlFor="finance-actor">Actor</Label>
              <Input id="finance-actor" required value={actor} disabled={busy} aria-invalid={Boolean(error)}
                onChange={(event) => { setActor(event.target.value); setError('') }} />
            </div>
            <div className="grid gap-1"><Label htmlFor="finance-comment">Comment (optional)</Label>
              <Input id="finance-comment" value={comment} disabled={busy} onChange={(event) => setComment(event.target.value)} />
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={!enabled} variant="primary" onClick={() => decide('APPROVE')}>Approve</Button>
            <Button disabled={!enabled} onClick={() => decide('REJECT')}>Reject</Button>
            {busy && <p role="status" className="self-center text-xs text-product">Recording decision…</p>}
          </div>
        </>
      ) : <p className="text-sm text-product">Finance sign-off opens when the proposal reaches review.</p>}
    </Card>
  )
}

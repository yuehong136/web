import { useId, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Check, Copy, Link2, Link2Off } from 'lucide-react'
import {
  reviews,
  type Gate,
  type NewGate,
  type Room,
} from '@/api/creative-reviews'
import { newId } from '@/api/creative'
import { newSecret, type Scope } from '@/api/creative-team'
import { ROUTES } from '@/constants'
import { Button } from '@/components/ui/button'
import { screeningLabel } from './screening-model'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogBody,
  DialogHeader,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { dateTime, Problem, Tool, useText } from './common'

function CopyLink({ url }: { url: string }) {
  const tx = useText()
  const input = useRef<HTMLInputElement>(null)
  const [ok, copied] = useState<boolean>()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      copied(true)
    } catch {
      input.current?.select()
      copied(false)
    }
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(
    window.location.hostname,
  )
  return (
    <div className="rv-field">
      <strong>{tx('rvCopyOnce')}</strong>
      <Input
        aria-label={tx('rvLink')}
        ref={input}
        readOnly
        autoComplete="off"
        value={url}
        onFocus={(e) => e.target.select()}
      />
      <Button onClick={() => void copy()}>
        {ok ? <Check /> : <Copy />}
        {tx(ok ? 'rvCopied' : 'rvCopy')}
      </Button>
      {ok === false && <p role="alert">{tx('rvCopyFailed')}</p>}
      {local && <p>{tx('rvLocalLink')}</p>}
    </div>
  )
}
const expiry = {
  '1': 'rvHour',
  '24': 'rvDay',
  '72': 'rvThreeDays',
  '168': 'rvWeek',
} as const
type Props = {
  scope: Scope
  room: Room
  sync: () => Promise<unknown>
  close: () => void
}
export function ScreeningLinks({ scope, room, sync, close }: Props) {
  const tx = useText()
  const field = useId()
  const [title, rename] = useState('')
  const [hours, duration] = useState<keyof typeof expiry>('24')
  const [mode, select] = useState<'comments' | 'view'>('view')
  const pending = useRef<{ body: NewGate; key: string } | null>(null)
  const [result, show] = useState<{ url: string; id: string }>()
  const [remove, prompt] = useState<Gate | null>(null)
  const frozen = room.state === 'approved' || room.state === 'published'
  const posts = !frozen && mode === 'comments'
  const issue = useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async () => {
      const old = pending.current?.body
      if (
        !pending.current ||
        !old ||
        old.feedback !== posts ||
        old.title !== title.trim() ||
        old.hours !== Number(hours)
      ) {
        pending.current = {
          body: {
            title: title.trim(),
            hours: Number(hours) as NewGate['hours'],
            feedback: posts,
            secret: newSecret(),
          },
          key: newId(),
        }
      }
      return reviews.grant(
        scope,
        room.id,
        pending.current.body,
        pending.current.key,
      )
    },
    onSuccess: async (item) => {
      const request = pending.current
      if (!request) return
      pending.current = null
      show({
        id: item.id,
        url:
          window.location.origin +
          ROUTES.SCREENING +
          '/' +
          item.id +
          '#' +
          request.body.secret,
      })
      rename('')
      await sync()
    },
  })
  const revoke = useMutation({
    mutationFn: (id: string) => reviews.revoke(scope, room.id, id),
    gcTime: 0,
    retry: false,
    onSuccess: async (item) => {
      if (item.id === result?.id) show(undefined)
      prompt(null)
      await sync()
    },
  })
  const active = room.links?.filter((p) => p.active) ?? []
  const past = room.links?.filter((p) => !p.active) ?? []
  const entry = (p: Gate) => (
    <div key={p.id} className="rv-pass">
      <div>
        <strong>{p.title}</strong>
        <p>
          {tx(p.feedback ? 'rvCanWrite' : 'rvOnly')} ·{' '}
          {p.active
            ? tx('rvExpires', { date: dateTime(p.expires_at) })
            : tx(p.revoked ? 'rvRevoked' : 'rvGateGone')}
        </p>
      </div>
      {p.active && (
        <Tool
          label={tx('rvRevoke') + ' · ' + p.title}
          disabled={revoke.isPending}
          onClick={() => prompt(p)}
        >
          <Link2Off />
        </Tool>
      )}
    </div>
  )
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !issue.isPending && !revoke.isPending) close()
      }}
    >
      <DialogContent size="md" modal closeOnOverlayClick={!result}>
        <DialogHeader>
          <DialogTitle>{tx('rvInvite')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="rv-form">
          <div className="rv-field">
            <strong>
              {screeningLabel(tx('vLabel', { n: room.number }), room.title)}
            </strong>
            <p>{tx('rvGateCopy')}</p>
          </div>
          {result &&
          !room.links?.some((p) => p.id === result.id && !p.active) ? (
            <>
              <CopyLink url={result.url} />
              <Button variant="outline" onClick={() => show(undefined)}>
                {tx('rvMakeAnother')}
              </Button>
            </>
          ) : (
            <>
              <Label htmlFor={field} className="rv-field">
                {tx('rvAlias')}
                <Input
                  maxLength={80}
                  placeholder={tx('rvAliasHint')}
                  id={field}
                  value={title}
                  onChange={(e) => rename(e.target.value)}
                  disabled={issue.isPending}
                />
              </Label>
              <div className="rv-field">
                <strong>{tx('rvDuration')}</strong>
                <SegmentedControl
                  fullWidth
                  value={hours}
                  aria-label={tx('rvDuration')}
                  onValueChange={duration}
                  disabled={issue.isPending}
                  options={(Object.keys(expiry) as (keyof typeof expiry)[]).map(
                    (value) => ({ value, label: tx(expiry[value]) }),
                  )}
                />
                {frozen ? (
                  <p>{tx('rvCapHelp')}</p>
                ) : (
                  <SegmentedControl
                    fullWidth
                    value={mode}
                    aria-label={tx('rvAccess')}
                    onValueChange={select}
                    disabled={issue.isPending}
                    options={[
                      { value: 'view', label: tx('rvOnly') },
                      { value: 'comments', label: tx('rvCanWrite') },
                    ]}
                  />
                )}
              </div>
              <Problem reason={issue.error} dismiss={issue.reset} />
              <Button
                loading={issue.isPending}
                disabled={!title.trim()}
                onClick={() => issue.mutate()}
              >
                <Link2 />
                {tx('rvShare')}
              </Button>
            </>
          )}
          <Problem reason={revoke.error} dismiss={revoke.reset} />
          {!!active.length && (
            <section>
              <strong>
                {tx('rvHistoryLinks')} · {active.length}
              </strong>
              {active.map(entry)}
            </section>
          )}
          {!!past.length && (
            <details>
              <summary>
                {tx('rvPastPasses')} · {past.length}
              </summary>
              {past.map(entry)}
            </details>
          )}
        </DialogBody>
        <ConfirmDialog
          open={!!remove}
          onOpenChange={(v) => {
            if (!v) prompt(null)
          }}
          title={tx('rvRevokeConfirm', { name: remove?.title ?? '' })}
          description={tx('rvRevokeEffect')}
          variant="destructive"
          confirmLabel={tx('rvRevoke')}
          cancelLabel={tx('cancel')}
          onConfirm={() => {
            if (remove) revoke.mutate(remove.id)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

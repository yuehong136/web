import { useId, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  BadgeCheck,
  Check,
  Download,
  GitPullRequest,
  History,
  LockKeyhole,
  PackageCheck,
  RotateCcw,
} from 'lucide-react'
import { newId } from '@/api/creative'
import {
  reviews,
  type Decision,
  type Release,
  type Room,
} from '@/api/creative-reviews'
import { teamKeys, type Scope } from '@/api/creative-team'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { screeningLabel } from './screening-model'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Problem, dateTime, useText } from './common'
import { downloadJson } from './download'
import { DeltaList } from './screening-delta'

const names = {
  request: 'rvRequest',
  approve: 'rvApprove',
  reopen: 'rvReopen',
  publish: 'rvPublish',
} as const
function Snapshot({
  manifest,
  download = false,
}: {
  manifest: Release
  download?: boolean
}) {
  const tx = useText()
  return (
    <div className="rv-proof">
      <span className="rv-row">
        <LockKeyhole />
        {tx('rvInProject')} · {tx('vLabel', { n: manifest.number })}
      </span>
      <small>
        {manifest.width} × {manifest.height} · {tx('rvApprovedBy')}{' '}
        {dateTime(manifest.approved)}
      </small>
      <code title={tx('rvHash')}>
        {tx('rvDigest', { value: manifest.sha256 })}
      </code>
      {download && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadJson(
              manifest,
              'Cairvo-v' +
                manifest.number +
                '-' +
                manifest.review_id.slice(0, 8) +
                '.json',
            )
          }
        >
          <Download />
          {tx('rvManifest')}
        </Button>
      )}
    </div>
  )
}
type Props = {
  scope: Scope
  room: Room
  sync: () => Promise<unknown>
  dirty: boolean
  head?: number
}
function Actions({ scope, room, sync, dirty, head }: Props) {
  const tx = useText()
  const approved = room.state === 'approved',
    owner = room.role === 'owner'
  const latest = !head || head === room.number
  const publish = owner && approved && latest
  const [action, choose] = useState<Decision>(
    approved ? (publish ? 'publish' : 'reopen') : 'approve',
  )
  const field = useId(),
    flag = useId()
  const [reason, write] = useState('')
  const [agree, accept] = useState(false)
  const [key] = useState(newId)
  const [confirm, setConfirm] = useState(false)
  const [checked, ack] = useState(room.serial)
  const open = room.notes.filter((n) => !n.thread_id && !n.resolved)
  const required = open.filter((n) => n.blocking).length
  const plan = useQuery({
    queryKey: [...teamKeys.detail(scope, room.id), 'publication', room.serial],
    queryFn: ({ signal }) => reviews.publication(scope, room.id, signal),
    enabled: publish,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const send = useMutation({
    mutationFn: () =>
      reviews.decide(
        scope,
        room.id,
        {
          action,
          reason: reason.trim(),
          serial: room.serial,
          ...(action === 'publish' ? { proof: plan.data!.proof } : {}),
        },
        key,
      ),
    gcTime: 0,
    retry: false,
    onSettled: async () => {
      await sync()
    },
  })
  const blocked =
    dirty ||
    checked !== room.serial ||
    (action === 'request' && !reason.trim()) ||
    (action === 'approve' && (required > 0 || (!!open.length && !agree))) ||
    (action === 'publish' &&
      (!publish || !plan.data || plan.isError || plan.isFetching))
  const options: Decision[] = approved
    ? publish
      ? ['publish', 'reopen']
      : ['reopen']
    : ['approve', 'request']
  const icons = {
    approve: BadgeCheck,
    request: GitPullRequest,
    publish: PackageCheck,
    reopen: RotateCcw,
  }
  const Icon = icons[action]
  return (
    <div className="rv-form">
      {options.length > 1 && (
        <SegmentedControl
          aria-label={tx('rvDecision')}
          disabled={send.isPending}
          fullWidth
          size="sm"
          value={action}
          onValueChange={(v) => {
            choose(v)
            accept(false)
            send.reset()
          }}
          options={options.map((value) => ({ value, label: tx(names[value]) }))}
        />
      )}
      {approved && !latest && <p>{tx('rvOlder')}</p>}
      {action === 'publish' && (
        <>
          {plan.data && (
            <>
              <Snapshot manifest={plan.data.manifest} />
              {plan.data.previous ? (
                <strong>
                  {tx('rvNewRelease', {
                    version: tx('vLabel', { n: plan.data.previous.number }),
                  })}
                </strong>
              ) : (
                <p>{tx('rvFirstRelease')}</p>
              )}
              {plan.data.delta && <DeltaList delta={plan.data.delta} />}
              <p>{tx('rvReleaseNote')}</p>
            </>
          )}
          {plan.isLoading && <output>{tx('rvWaiting')}</output>}
          {plan.error && (
            <Problem reason={plan.error}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void plan.refetch()}
              >
                {tx('retry')}
              </Button>
            </Problem>
          )}
        </>
      )}
      {action === 'approve' && (
        <>
          <p>{tx('rvFrozen')}</p>
          {!!open.length && !required && (
            <Label htmlFor={flag} className="rv-row">
              <Checkbox id={flag} checked={agree} onCheckedChange={accept} />
              {tx('rvFreezeWarning')}
            </Label>
          )}
        </>
      )}
      {action === 'reopen' && <p>{tx('rvResuming')}</p>}
      <Label htmlFor={field} className="rv-field">
        {tx('rvReason')}
        <Input
          id={field}
          value={reason}
          onChange={(e) => write(e.target.value)}
          maxLength={400}
          disabled={send.isPending}
          placeholder={tx(
            action === 'request' ? 'rvNeedReason' : 'rvReasonHint',
          )}
          required={action === 'request'}
        />
      </Label>
      {checked !== room.serial && (
        <>
          <p>{tx('review_changed')}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              ack(room.serial)
              accept(false)
            }}
          >
            {tx('rvCheckAgain')}
          </Button>
        </>
      )}
      {dirty && <p>{tx('rvOnlyReply')}</p>}
      <Problem reason={send.error} />
      <Button
        disabled={blocked}
        loading={send.isPending}
        onClick={() =>
          action === 'publish' ? setConfirm(true) : send.mutate()
        }
      >
        <Icon />
        {tx(names[action])}
      </Button>
      {action === 'publish' && confirm && (
        <ConfirmDialog
          open
          onOpenChange={setConfirm}
          title={tx('rvPublishCheck', { n: room.number })}
          description={tx('rvReleaseNote')}
          icon={<PackageCheck />}
          pending={send.isPending}
          confirmLabel={tx('rvFinalize')}
          cancelLabel={tx('cancel')}
          onConfirm={() => {
            if (!blocked && !send.isPending) send.mutate()
            else if (blocked) setConfirm(false)
          }}
        >
          <strong className="break-words">{room.title}</strong>
          {blocked && <p>{tx('review_changed')}</p>}
          <Problem reason={send.error} />
        </ConfirmDialog>
      )}
    </div>
  )
}
export function DecisionPanel(props: Props) {
  const { room } = props
  const tx = useText()
  const open = room.notes.filter((n) => !n.thread_id && !n.resolved)
  const required = open.filter((n) => n.blocking).length
  const pending = room.state !== 'published'
  return (
    <div className="rv-pane-body rv-form">
      {pending && (
        <>
          <div className="rv-gate-status" data-blocked={!!required}>
            <strong>
              {tx(
                required
                  ? 'rvNeeds'
                  : open.length
                    ? 'rvPending'
                    : room.notes.length
                      ? 'rvResolved'
                      : 'rvNoBlocks',
                { n: required || open.length },
              )}
            </strong>
            <small>
              {screeningLabel(tx('vLabel', { n: room.number }), room.title)}
            </small>
          </div>
          {room.role === 'approver' || room.role === 'owner' ? (
            <Actions
              key={
                room.state +
                ':' +
                room.decisions.length +
                ':' +
                (props.head === room.number)
              }
              {...props}
            />
          ) : (
            <p>{tx('rvAwaiting')}</p>
          )}
        </>
      )}
      <strong className="rv-row">
        <History />
        {tx('rvLog')}
      </strong>
      {!room.decisions.length && <p>{tx('rvNoDecisions')}</p>}
      <ol className="rv-log">
        {room.decisions
          .slice()
          .reverse()
          .map((d, i) => (
            <li key={d.at + i}>
              <strong>
                <Check />
                {tx(names[d.action])}
              </strong>
              <small>
                {d.name} · {dateTime(d.at)}
              </small>
              {d.reason && <p>{d.reason}</p>}
              {d.manifest && <Snapshot manifest={d.manifest} download />}
            </li>
          ))}
      </ol>
    </div>
  )
}

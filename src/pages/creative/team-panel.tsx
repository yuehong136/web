import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  GitBranch,
  KeyRound,
  LockKeyhole,
  LockOpen,
  RefreshCw,
  ShieldAlert,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react'
import {
  teams,
  teamKeys,
  type TeamInfo,
  type TeamRole,
} from '@/api/creative-team'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { Tool, Problem, useText, dateTime } from './common'
import { isDirty } from './desk'
import { useDesk, useSession } from './session'
import styles from './team-panel.css?inline'

export const roleName = {
  editor: 'tmEditor',
  approver: 'tmApprover',
  reviewer: 'tmReviewer',
} as const
export const roleHelp = {
  editor: 'tmEditorHint',
  approver: 'tmApproverHint',
  reviewer: 'tmReviewerHint',
} as const
type Member = TeamInfo['members'][number]
type Change = Pick<Member, 'id' | 'name' | 'role'> & { remove: boolean }
function Members({ info }: { info: TeamInfo }) {
  const { team } = useSession()
  const tx = useText()
  const [text, search] = useState('')
  const [role, pick] = useState<TeamRole>('reviewer')
  const [action, confirm] = useState<Change>()
  const term = useDebouncedValue(text.trim(), 250)
  const people = useQuery({
    queryKey: [...teamKeys.info(team.scope), 'directory', term],
    queryFn: ({ signal }) => teams.directory(team.scope, term, signal),
    retry: false,
    gcTime: 0,
  })
  const change = useMutation({
    retry: false,
    mutationFn: (cmd: Change) =>
      cmd.remove
        ? teams.revoke(team.scope, cmd.id)
        : teams.grant(team.scope, cmd.id, cmd.role),
    onSuccess: async (data) => {
      await team.refresh(data)
      confirm(undefined)
    },
    onError: () => void team.refresh(),
  })
  const users =
    people.data?.items.filter(
      (p) => !info.members.some((m) => m.user_id === p.id),
    ) ?? []
  return (
    <>
      <section>
        <h3>
          <Users />
          {tx('tmTitle')} · {info.members.length}
        </h3>
        <p>{tx('tmBranchHint')}</p>
        {info.members.map((m) => (
          <div key={m.id} className="tm-person">
            <span>{m.name}</span>
            <small>{m.active ? tx(roleName[m.role]) : tx('tmInactive')}</small>
            <Tool
              label={tx('tmRemove') + ' · ' + m.name}
              disabled={change.isPending}
              onClick={() => confirm({ ...m, remove: true })}
            >
              <UserMinus />
            </Tool>
          </div>
        ))}
      </section>
      <section>
        <h3>
          <UserPlus />
          {tx('tmDirectory')}
        </h3>
        <SegmentedControl
          size="sm"
          value={role}
          aria-label={tx('tmRoles')}
          onValueChange={pick}
          fullWidth
          options={(['reviewer', 'editor', 'approver'] as const).map(
            (value) => ({ value, label: tx(roleName[value]) }),
          )}
        />
        <p>{tx(roleHelp[role])}</p>
        <Input
          type="search"
          inputSize="sm"
          aria-label={tx('tmSearch')}
          placeholder={tx('tmSearch')}
          maxLength={100}
          value={text}
          onChange={(e) => search(e.target.value)}
        />
        <Problem reason={people.error ?? change.error} />
        {people.isLoading || term !== text.trim() ? (
          <output>{tx('loading')}</output>
        ) : (
          !!people.data && (
            <div className="tm-directory">
              {users.map((p) => (
                <div key={p.id} className="tm-person">
                  <span>{p.name}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={change.isPending}
                    onClick={() => confirm({ ...p, role, remove: false })}
                  >
                    <UserPlus />
                    {tx('tmAdd')}
                  </Button>
                </div>
              ))}
              {!users.length && (
                <p>{tx(term ? 'tmNoMatches' : 'tmNoMember')}</p>
              )}
              {people.data.more && <p>{tx('tmMore')}</p>}
            </div>
          )
        )}
        <small>{tx('tmNoInvite')}</small>
      </section>
      <ConfirmDialog
        open={!!action}
        onOpenChange={(v) => {
          if (!v) confirm(undefined)
        }}
        title={tx(action?.remove ? 'tmRemoveWho' : 'tmGrant', {
          name: action?.name ?? '',
          role: tx(roleName[role]),
        })}
        description={tx(action?.remove ? 'tmRemoveHint' : roleHelp[role])}
        variant={action?.remove ? 'destructive' : 'default'}
        onConfirm={() => {
          if (action) change.mutate(action)
        }}
        confirmLabel={tx(action?.remove ? 'tmRemove' : 'tmAdd')}
        cancelLabel={tx('cancel')}
      />
    </>
  )
}
function LockTools({ info }: { info: TeamInfo }) {
  const { team, data } = useSession()
  const tx = useText()
  const [breaking, ask] = useState<string>()
  const { checkout } = info
  const { held, change } = team
  const stale = info.head > data.revision.number
  const name = checkout?.mine ? tx('tmMine') : (checkout?.name ?? '')
  return (
    <section className="tm-lock">
      <h3>
        {checkout ? <LockKeyhole /> : <LockOpen />}
        {held
          ? tx('tmLocked')
          : checkout
            ? tx('tmPeer', { name })
            : tx('tmFree')}
      </h3>
      <p>
        {checkout
          ? tx('tmUntil', { date: dateTime(checkout.expires_at) })
          : tx('tmLockInfo')}
      </p>
      {stale && <p>{tx('tmOpenOld')}</p>}
      <div className="cs-row">
        {!checkout || held ? (
          <Button
            variant={held ? 'outline' : 'default'}
            size="sm"
            loading={change.isPending}
            disabled={stale && !held}
            onClick={() => change.mutate(held ? 'release' : 'acquire')}
          >
            {held ? <LockOpen /> : <KeyRound />}
            {tx(held ? 'tmPass' : 'tmGuard')}
          </Button>
        ) : (
          info.role === 'owner' && (
            <Button
              variant="outline"
              size="sm"
              disabled={change.isPending}
              onClick={() => ask(checkout.id)}
            >
              <ShieldAlert />
              {tx('tmOverride')}
            </Button>
          )
        )}
        <Tool
          label={tx('tmRefresh')}
          disabled={team.status.isFetching}
          onClick={() => void team.refresh()}
        >
          <RefreshCw />
        </Tool>
      </div>
      <Problem reason={change.error} dismiss={change.reset} />
      <ConfirmDialog
        open={!!breaking && breaking === checkout?.id}
        onOpenChange={(v) => {
          if (!v) ask(undefined)
        }}
        title={tx('tmForce', { name })}
        description={tx('tmForceHelp')}
        variant="destructive"
        confirmLabel={tx('tmOverride')}
        cancelLabel={tx('cancel')}
        onConfirm={() => {
          if (breaking && breaking === checkout?.id)
            change.mutate({ breakId: breaking })
        }}
      />
    </section>
  )
}
export function TeamPanel({ close }: { close: () => void }) {
  const { team } = useSession()
  const info = team.status.data
  const tx = useText()
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent size="md" modal>
        <style>{styles}</style>
        <DialogHeader>
          <DialogTitle>{tx('tmTeam')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="tm-panel">
          <Problem reason={team.status.error}>
            <Button size="sm" onClick={() => void team.refresh()}>
              {tx('retry')}
            </Button>
          </Problem>
          {!info ? (
            team.status.isLoading && <output>{tx('loading')}</output>
          ) : (
            <>
              <div className="tm-path">
                <GitBranch />
                <strong>{info.project}</strong>
                <span>
                  {info.branch} · {tx('vLabel', { n: info.head })}
                </span>
              </div>
              <LockTools info={info} />
              {info.role === 'owner' ? (
                <Members info={info} />
              ) : (
                <p>{tx(roleHelp[info.role])}</p>
              )}
            </>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
export function TeamNotice({ manage }: { manage: () => void }) {
  const { team, sharedBranch, data, reload, store } = useSession()
  const { held, status, change } = team
  const dirty = useDesk(isDirty)
  const tx = useText()
  const [prompt, ask] = useState(false)
  const load = useMutation({
    mutationFn: reload,
    retry: false,
    onSuccess: () => void team.refresh(),
  })
  const info = status.data
  const lock = info?.checkout
  const stale = info && info.head > data.revision.number
  if (!sharedBranch && !lock && !stale && !status.error && !change.error)
    return null
  return (
    <>
      <style>{styles}</style>
      <div
        className="tm-banner"
        data-alert={!!(status.error || stale || change.error)}
      >
        {held || lock ? <LockKeyhole /> : <Users />}
        <span>
          {status.error
            ? tx('tmLost')
            : stale
              ? tx('tmOpenOld')
              : held
                ? tx('tmLocked')
                : lock
                  ? tx('tmPeer', { name: lock.mine ? tx('tmMine') : lock.name })
                  : tx('tmGrabToSave')}
        </span>
        {stale ? (
          <Button
            size="sm"
            variant="outline"
            loading={load.isPending}
            onClick={() => {
              store.setState({ playing: false })
              if (dirty) ask(true)
              else load.mutate()
            }}
          >
            {tx('tmOpenNew', { version: tx('vLabel', { n: info.head }) })}
          </Button>
        ) : (held || (!lock && sharedBranch && info)) && !status.error ? (
          <Button
            size="sm"
            variant="outline"
            loading={change.isPending}
            onClick={() => change.mutate(held ? 'release' : 'acquire')}
          >
            {tx(held ? 'tmPass' : 'tmGuard')}
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={manage}>
            {tx('tmTeam')}
          </Button>
        )}
        <Problem reason={load.error} dismiss={load.reset} />
        <Problem reason={change.error} dismiss={change.reset} />
      </div>
      <ConfirmDialog
        open={prompt}
        onOpenChange={ask}
        title={tx('tmNewer')}
        description={tx('tmNonrecover')}
        variant="destructive"
        confirmLabel={tx('reopen')}
        cancelLabel={tx('cancel')}
        onConfirm={() => load.mutate()}
      />
    </>
  )
}

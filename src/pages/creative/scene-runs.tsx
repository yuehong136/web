import { useState } from 'react'
import {
  isActive,
  type SceneRun,
  type Offer,
  type Selection,
} from '@/api/creative-runs'
import { Button } from '@/components/ui/button'
import { Problem, useText } from './common'
import { useSession, useDesk } from './session'
import { useRunActions, useArchivedRun, type RunFeed } from './use-scene-runs'
import { waiting } from './scene-work'
import { SceneApproval } from './scene-approval'
import { SceneRequest } from './scene-request'
import { SceneReceipt } from './scene-receipt'
import { SceneHistory, type ArchiveScope } from './scene-history'
import type { SceneFocus } from './scene-viewer'
import styles from './scene-runs.css?inline'

type Props = SceneFocus & { feed: RunFeed; save: () => void }
export function SceneRuns({ feed, save, ...focus }: Props) {
  const tx = useText(),
    { store } = useSession()
  const state = useDesk((s) => s.sceneTask)
  const saved = useDesk((s) => s.base.id)
  const actions = useRunActions()
  const items = feed.data?.items ?? []
  const active = items.find(isActive)
  const current = items.filter((r) => r.revision_id === saved)
  const resume = current.find(waiting)
  const [scope, setScope] = useState<ArchiveScope>({ pages: [] })
  const live = state?.id
    ? items.find((r) => r.id === state.id)
    : !state
      ? (active ?? resume ?? current[0])
      : undefined
  const archivedId =
    !live && !feed.isPending && state?.id && state.id !== 'history'
      ? state.id
      : undefined
  const archived = useArchivedRun(archivedId)
  const selected = live ?? archived.data?.run
  const [review, show] = useState<Offer | SceneRun | null>(null)
  const refreshed =
    review && 'id' in review && review.id === selected?.id
      ? selected
      : undefined
  const changed =
    review &&
    'id' in review &&
    (!refreshed ||
      refreshed.epoch !== review.epoch ||
      refreshed.state !== 'paused')
  const refresh = () => {
    void feed.refetch()
    if (archivedId) void archived.refetch()
  }
  function switchTo(id?: string) {
    actions.reset()
    store.setState({ sceneTask: id ? { id } : { mode: 'preview' } })
  }
  const history = () => switchTo('history')
  const create = () => switchTo()
  function receive(item: Offer | SceneRun) {
    if ('plan' in item) show(item)
    else {
      show(null)
      store.setState({ sceneTask: { id: item.id } })
    }
  }
  const quote = (selection: Selection) =>
    actions.send({ action: 'quote', selection }, receive)
  const control = (action: 'resume' | 'pause' | 'stop') => {
    if (!selected) return
    actions.reset()
    if (action === 'resume') show(selected)
    else actions.send({ action, run: selected }, receive)
  }
  const approve = (count: number, repeat: boolean) => {
    if (!review || changed) return
    if ('id' in review)
      actions.send({ action: 'resume', run: review, count, repeat }, receive)
    else
      actions.send({ action: 'start', offer: review, count, repeat }, receive)
  }
  return (
    <>
      <style>{styles}</style>
      {feed.error && (
        <Problem reason={feed.error}>
          <Button variant="ghost" size="sm" onClick={refresh}>
            {tx('retry')}
          </Button>
        </Problem>
      )}
      {!review && <Problem reason={actions.error} dismiss={actions.reset} />}
      {feed.isPending ? (
        <output className="cs-muted">{tx('busy')}</output>
      ) : archivedId && archived.error ? (
        <Problem reason={archived.error}>
          <Button size="sm" variant="ghost" onClick={history}>
            {tx('runHistory')}
          </Button>
          <Button size="sm" onClick={refresh}>
            {tx('historyRetry')}
          </Button>
        </Problem>
      ) : archivedId && archived.isPending ? (
        <output className="cs-muted">{tx('busy')}</output>
      ) : selected ? (
        <SceneReceipt
          key={selected.id}
          run={selected}
          busy={!!active}
          history={history}
          pending={actions.pending}
          create={create}
          control={control}
          refresh={refresh}
        />
      ) : state?.id ? (
        <SceneHistory
          live={items}
          scope={scope}
          change={setScope}
          refresh={refresh}
          select={switchTo}
          create={create}
        />
      ) : (
        <SceneRequest
          key={state?.request ?? state?.target ?? state?.mode}
          {...focus}
          intent={
            state?.mode
              ? {
                  mode: state.mode,
                  target: state.target,
                  targets: state.targets,
                }
              : null
          }
          hasHistory={!!items.length}
          history={history}
          pending={actions.pending}
          quote={quote}
          busy={!!active}
          save={save}
        />
      )}
      {review && (
        <SceneApproval
          tree={focus.tree}
          value={review}
          pending={actions.pending}
          stale={!!changed}
          error={changed ? 'run_changed' : actions.error}
          close={() => {
            show(null)
            actions.reset()
          }}
          approve={approve}
        />
      )}
    </>
  )
}

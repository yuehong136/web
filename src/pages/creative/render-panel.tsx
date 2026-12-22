import { useState, type ReactNode } from 'react'
import isEqual from 'lodash/isEqual'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Orbit, RefreshCw } from 'lucide-react'
import {
  renders,
  working,
  type RenderJob,
  type RenderCatalog,
} from '@/api/creative-renders'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Problem, useText } from './common'
import { useDesk, useSession } from './session'
import { RenderSetup, type RenderPick } from './render-plan'
import { Result } from './render-result'
import './render-panel.css'

export function RenderPanel({
  close,
  version,
  proof,
}: {
  version?: string
  close: () => void
  proof: ReactNode
}) {
  const tx = useText()
  const cache = useQueryClient()
  const space = useSession()
  const base = useDesk((s) => s.base)
  const layer = useDesk((s) => s.layer)
  const board = useDesk((s) => s.doc.board)
  const path = { pid: space.pid, bid: base.branch_id }
  const key = ['creative', space.owner, 'render', path] as const
  const [mode, view] = useState<'new' | 'results' | undefined>(
    version ? 'new' : undefined,
  )
  const [lookup, select] = useState<string>()
  const [choice, update] = useState<RenderPick>({
    tool: version,
    layer: version ? undefined : layer,
    color: 'brass',
  })
  const selected = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => renders.catalog(path, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: (q) =>
      q.state.data?.online && q.state.data.jobs.some(working) ? 1500 : 15000,
  })
  const book =
    selected.data?.online && !selected.isError ? selected.data : undefined
  const refresh = () => {
    void selected.refetch()
  }
  const change = (job: RenderJob) => {
    cache.setQueryData<RenderCatalog>(key, (old) => {
      if (
        !old?.online ||
        !old.choices.some(
          (t) => isEqual(t.pin, job.case.pin) && t.profile === job.case.profile,
        )
      )
        return old
      const current = old.jobs.find((j) => j.id === job.id)
      if (
        current &&
        (current.events.length > job.events.length ||
          (current.asset_id && !job.asset_id))
      )
        return old
      const rows = old.jobs.some((j) => j.id === job.id)
        ? old.jobs.map((j) => (j.id === job.id ? job : j))
        : [job, ...old.jobs].slice(0, 12)
      return { ...old, jobs: rows }
    })
    view('results')
    select(job.id)
  }
  const recent = book?.jobs ?? []
  const active = recent.find(working)
  const job = lookup
    ? recent.find((j) => j.id === lookup)
    : (active ?? recent[0])
  const tab = mode ?? (active ? 'results' : 'new')
  // When an in-flight job finishes, keep its inspection view open.
  if (book && !mode) {
    view(tab)
    if (active) select(active.id)
  }
  const parts = board.layers.flatMap((l) => {
    const asset =
      l.kind === 'image' &&
      l.visible &&
      l.opacity > 0 &&
      l.asset_id &&
      space.library.get(l.asset_id)
    return asset ? [{ asset, layer: l }] : []
  })
  const fresh = () => {
    if (job)
      update({
        layer: job.case.layer_id,
        color: job.case.palette,
        tool: job.case.pin.version_id,
      })
    view('new')
  }
  return (
    <Dialog
      open
      onOpenChange={(show) => {
        if (!show) close()
      }}
    >
      <DialogContent modal size="2xl" className="csr-window">
        <DialogHeader className="csr-header pt-space-md">
          <DialogTitle className="pr-0">
            <Orbit aria-hidden />
            {tx('xrTitle')}
          </DialogTitle>
          <DialogDescription>
            {tx('xrVer', { n: base.number })}
          </DialogDescription>
          <SegmentedControl<'new' | 'results'>
            aria-label={tx('xrMode')}
            className="csr-modes"
            value={tab}
            size="sm"
            onValueChange={(mode) => {
              view(mode)
              if (mode === 'results') select(undefined)
            }}
            options={[
              { label: tx('xrNew'), value: 'new' },
              {
                label:
                  tx('xrHistory') +
                  (recent.length ? ' · ' + recent.length : ''),
                value: 'results',
              },
            ]}
          />
        </DialogHeader>
        {selected.isLoading ? (
          <output className="csr-empty">{tx('xrReview')}</output>
        ) : !book ? (
          <div className="csr-empty">
            <Problem reason={selected.error ?? 'render_offline'} />
            <Button variant="outline" onClick={refresh}>
              <RefreshCw />
              {tx('retry')}
            </Button>
          </div>
        ) : tab === 'results' ? (
          job ? (
            <Result
              key={job.id}
              job={job}
              book={book}
              refresh={refresh}
              change={change}
              inspect={select}
              next={fresh}
            />
          ) : (
            <div className="csr-empty">
              <strong>{tx(lookup ? 'xrMissing' : 'xrNone')}</strong>
              <p>{tx('xrWindow')}</p>
              {recent.length > 0 && (
                <Button onClick={() => select(undefined)}>
                  {tx('xrHistory')}
                </Button>
              )}
              <Button variant="outline" onClick={() => view('new')}>
                {tx('xrNew')}
              </Button>
            </div>
          )
        ) : version &&
          choice.tool === version &&
          !book.choices.some((t) => t.pin.version_id === version) ? (
          <div className="csr-empty">
            <strong role="alert">{tx('render_skill_changed')}</strong>
            <Button onClick={refresh}>{tx('xrAgain')}</Button>
            {book.choices.length > 0 && (
              <Button
                variant="outline"
                onClick={() => update({ layer, color: 'brass' })}
              >
                {tx('xrDifferent')}
              </Button>
            )}
          </div>
        ) : !book.choices.length ? (
          <div className="csr-empty">
            <strong>{tx('xrEmpty')}</strong>
            <p>{tx('xrNeed')}</p>
            <Link to="/skills" target="_blank" rel="noopener noreferrer">
              {tx('xrLibrary')}
            </Link>
            <Button onClick={refresh} variant="outline">
              {tx('xrAgain')}
            </Button>
          </div>
        ) : !parts.length ? (
          <div className="csr-empty">
            <p>{tx('xrNoLayers')}</p>
          </div>
        ) : (
          <RenderSetup
            key={base.id}
            tools={book.choices}
            parts={parts}
            proof={proof}
            choice={choice}
            update={update}
            refresh={refresh}
            started={(job) => {
              change(job)
              refresh()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

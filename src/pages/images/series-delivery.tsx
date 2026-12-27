import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  Download,
  FileArchive,
  Film,
  LoaderCircle,
  RotateCw,
  TriangleAlert,
} from 'lucide-react'
import { APIError } from '@/api/client'
import type { SeriesRun } from '@/api/image-series'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ROUTES } from '@/constants'
import { useVersionRender } from '@/hooks/use-artwork-request'
import { imageOwner } from '@/hooks/use-image-generation-request'
import {
  SeriesDialog,
  SeriesIcon,
  SeriesSelect,
} from '@/pages/images/series-controls'
import { layoutKey, sk } from '@/pages/images/series-sheet'
import { issueKey } from '@/pages/images/series-stage'
import type { SeriesStudio } from '@/pages/images/use-series-studio'
import { WorkError } from '@/pages/images/work-feedback'
import { useAuthStore } from '@/stores/auth'
import { formatDate } from '@/lib/utils'

type Props = { s: SeriesStudio }
export function SeriesReview({ s }: Props) {
  const { t } = useTranslation()
  const {
    selected,
    blocked,
    warnings,
    delivery: { mutation },
  } = s
  const canOmit = blocked.length > 0 && blocked.length < selected.length
  const back = () => {
    mutation.reset()
    s.open(undefined)
  }
  return (
    <SeriesDialog
      title={t(sk + 'reviewTitle', { count: selected.length })}
      hint={t(sk + 'reviewHint')}
      close={back}
      pending={mutation.isPending}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={back}
          >
            {t(sk + 'backEdit')}
          </Button>
          {canOmit ? (
            <Button
              type="button"
              disabled={!s.canReview}
              onClick={s.omitBlocked}
            >
              {t(sk + 'omit', { count: blocked.length })}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={!s.canReview || !!blocked.length}
              onClick={() => s.submit()}
            >
              {mutation.isPending ? (
                <LoaderCircle className="animate-spin motion-reduce:animate-none" />
              ) : (
                <Check />
              )}
              {t(sk + 'deliver', { count: selected.length })}
            </Button>
          )}
        </>
      }
    >
      <div className="layout-summary">
        <strong>
          {t(sk + 'totals', {
            rows: s.rows.filter((r) => r.selected.length).length,
            pass: selected.length - blocked.length - warnings.length,
            warnings: warnings.length,
            blocked: blocked.length,
          })}
        </strong>
        <span>{t(sk + 'local')}</span>
      </div>
      {mutation.isError && (
        <WorkError
          error={mutation.error}
          retry={() => {
            back()
            void s.refresh()
          }}
        />
      )}
      <ul className="grid gap-space-sm">
        {selected.map((cell) => {
          const { row, format, board } = cell
          if (!board) return null
          const label = row.alias + ' · ' + t(layoutKey + 'board.' + format)
          return (
            <li key={row.id + format} className="series-receipt">
              <span className="series-swatch">
                {board.png ? (
                  <img alt="" src={'data:image/png;base64,' + board.png} />
                ) : (
                  <TriangleAlert />
                )}
              </span>
              <div className="min-w-0">
                <strong className="block truncate">{label}</strong>
                <p>{board.width + ' × ' + board.height + ' px'}</p>
                {board.error ? (
                  <p role="alert">{t(issueKey(board.error))}</p>
                ) : (
                  board.warnings.map((w) => <p key={w}>{t(issueKey(w))}</p>)
                )}
              </div>
              {board.error || board.warnings.length ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => {
                    mutation.reset()
                    s.locate(cell)
                  }}
                  aria-label={t(sk + 'inspectCell', { name: label })}
                >
                  {t(sk + 'locate')}
                </Button>
              ) : (
                <Check className="size-icon-sm text-success-fg" />
              )}
            </li>
          )
        })}
      </ul>
    </SeriesDialog>
  )
}
type ResultsProps = Props & { openVersion: (id: string) => void }
function save(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  try {
    link.click()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }
}
function Receipt({
  s,
  item,
  openVersion,
  disabled,
  exclude,
  filter,
  download,
  video,
}: ResultsProps & {
  item: SeriesRun['items'][number]
  disabled: boolean
  exclude: string[]
  filter: (values: string[]) => void
  download: (ids: string[], kind: 'png' | 'zip') => void
  video: (id: string) => void
}) {
  const { t } = useTranslation()
  return (
    <section className="grid min-w-0 gap-space-xs">
      <div className="layout-row">
        <strong className="truncate">{item.alias}</strong>
        <span className="text-xs text-fg-muted">
          {t(sk + 'state.' + item.state)}
        </span>
      </div>
      {item.state === 'failed' && (
        <div className="series-inline">
          <WorkError
            error={
              new APIError(
                409,
                'ROW_FAILED',
                item.error ?? 'series_render_failed',
              )
            }
          />
          {s.current ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || !s.ready}
              onClick={() => s.submit(item.id)}
            >
              <RotateCw />
              {t(sk + 'retryRow')}
            </Button>
          ) : (
            <p>{t(sk + 'pastRun')}</p>
          )}
        </div>
      )}
      {item.outputs.map((o) => {
        const id = o.version_id
        const label = t(layoutKey + 'board.' + o.id) + ' · V' + o.number
        const name = item.alias + ' · ' + label
        return (
          <div key={id} className="series-receipt">
            <Checkbox
              aria-label={t(sk + 'exportItem', { name })}
              checked={o.available && !exclude.includes(id)}
              disabled={disabled || !o.available}
              onCheckedChange={(yes) =>
                filter(yes ? exclude.filter((i) => i !== id) : [...exclude, id])
              }
            />
            <div className="min-w-0">
              <strong>{label}</strong>
              <p>
                {o.width + ' × ' + o.height}
                {o.reused ? ' · ' + t(sk + 'reused') : ''}
              </p>
            </div>
            {o.available ? (
              <div className="series-inline">
                <SeriesIcon
                  label={t(sk + 'png', { name })}
                  disabled={disabled}
                  action={() => download([id], 'png')}
                >
                  <Download />
                </SeriesIcon>
                <SeriesIcon
                  label={t(sk + 'video', { name })}
                  disabled={disabled}
                  action={() => video(id)}
                >
                  <Film />
                </SeriesIcon>
                <SeriesIcon
                  label={t(sk + 'openVersion', { name })}
                  disabled={disabled}
                  action={() => openVersion(id)}
                >
                  <ArrowUpRight />
                </SeriesIcon>
              </div>
            ) : (
              <p>{t(sk + 'gone')}</p>
            )}
          </div>
        )
      })}
    </section>
  )
}
export function SeriesResults({ s, openVersion }: ResultsProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { status, pack, mutation, owner } = s.delivery
  const render = useVersionRender(s.saved.artwork_id)
  const [exclude, filter] = useState<string[]>([])
  const result = status.data
  const active = s.activeRun
  const running = mutation.isPending || pack.isPending || render.isPending
  const disabled = running || active || !s.online || status.isError
  const outputs = result?.items.flatMap((r) => r.outputs) ?? []
  const available = outputs.filter((o) => o.available).map((o) => o.version_id)
  const ids = available.filter((id) => !exclude.includes(id))
  const number = result?.items.reduce((n, r) => n + r.selected.length, 0) ?? 0
  const same = () => imageOwner(useAuthStore.getState()) === owner
  function close() {
    mutation.reset()
    pack.reset()
    s.open(undefined)
  }
  function download(versions: string[], kind: 'zip' | 'png') {
    if (disabled || !result || !versions.length) return
    pack.mutate(
      { run: result, versions, kind },
      {
        onSuccess: (blob) => {
          if (same())
            save(
              blob,
              'series-' +
                result.id.slice(0, 8) +
                (kind === 'png'
                  ? '-V' +
                    outputs.find((o) => o.version_id === versions[0])?.number
                  : '') +
                '.' +
                kind,
            )
        },
      },
    )
  }
  function video(id: string) {
    if (disabled) return
    render.mutate(
      { id, purpose: 'video_frame' },
      {
        onSuccess: (file) => {
          if (same()) void navigate(ROUTES.VIDEOS + '?frame=' + file)
        },
      },
    )
  }
  return (
    <SeriesDialog
      title={t(sk + 'results')}
      hint={t(sk + 'resultsHint')}
      close={close}
      pending={running}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={close}
            disabled={running}
          >
            {t(sk + 'backEdit')}
          </Button>
          <Button
            type="button"
            disabled={disabled || !ids.length}
            onClick={() => download(ids, 'zip')}
          >
            {pack.isPending ? (
              <LoaderCircle className="animate-spin motion-reduce:animate-none" />
            ) : (
              <FileArchive />
            )}
            {t(sk + 'zip', { count: ids.length })}
          </Button>
        </>
      }
    >
      {s.saved.runs.length > 1 && (
        <SeriesSelect
          title={t(sk + 'selectRun')}
          value={s.runId ?? ''}
          disabled={running || active}
          choose={(v) => {
            filter([])
            mutation.reset()
            pack.reset()
            render.reset()
            s.setRunId(v)
          }}
          options={s.saved.runs.map((r) => ({
            value: r.id,
            label:
              t(sk + 'run', { revision: r.revision }) +
              ' · ' +
              formatDate(r.created_at) +
              ' · ' +
              t(sk + 'state.' + r.state),
          }))}
        />
      )}
      {status.isPending && <output>{t('common.loading')}</output>}
      {status.isError && (
        <WorkError error={status.error} retry={() => void status.refetch()} />
      )}
      {mutation.isError && (
        <WorkError error={mutation.error} retry={() => void status.refetch()} />
      )}
      {render.isError && <WorkError error={render.error} />}
      {pack.isError && (
        <WorkError error={pack.error} retry={() => void status.refetch()} />
      )}
      {render.isPending && <output>{t(sk + 'rendering')}</output>}
      {result && !status.isError && (
        <>
          <div className="layout-summary">
            <div className="layout-row">
              <output className="font-semibold">
                {t(sk + 'delivered', {
                  done: outputs.length,
                  total: number,
                  state: t(sk + 'state.' + result.state),
                })}
              </output>
              <span>{t(sk + 'zero')}</span>
            </div>
            {active ? (
              <progress
                className="w-full"
                aria-label={t(sk + 'results')}
                value={outputs.length}
                max={number}
              />
            ) : (
              <p>{t(sk + 'exportHint')}</p>
            )}
          </div>
          {available.length > 1 && (
            <div className="layout-row">
              <span className="text-xs text-fg-muted">
                {t(sk + 'pickExports')}
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => filter(ids.length ? available : [])}
              >
                {t(sk + (ids.length ? 'clearExports' : 'allExports'))}
              </Button>
            </div>
          )}
          {result.items.map((item) => (
            <Receipt
              key={item.id}
              item={item}
              s={s}
              openVersion={openVersion}
              exclude={exclude}
              disabled={disabled}
              filter={filter}
              download={download}
              video={video}
            />
          ))}
        </>
      )}
    </SeriesDialog>
  )
}

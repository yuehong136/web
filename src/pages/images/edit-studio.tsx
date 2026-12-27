import { useState } from 'react'
import { editMethod } from '@/api/image-edits'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  CloudCheck,
  CloudOff,
  CloudUpload,
  Ellipsis,
  RefreshCw,
  TriangleAlert,
  X,
} from 'lucide-react'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ModalTitle, ModalDescription } from '@/components/ui/modal-primitives'
import { useEditList } from '@/hooks/use-edit-request'
import { layoutNs } from '@/pages/images/draft-bar'
import { EditApproval } from '@/pages/images/edit-approval'
import { EditCanvas } from '@/pages/images/edit-canvas'
import { EditFields, EditModel } from '@/pages/images/edit-fields'
import { editNs as k } from '@/pages/images/edit-geometry'
import { EditRail } from '@/pages/images/edit-rail'
import {
  Candidate,
  DraftUsage,
  EditFooter,
  Status,
} from '@/pages/images/edit-results'
import { useEditMarks } from '@/pages/images/use-edit-marks'
import {
  useEditSession,
  type EditProps,
  type EditScope,
  type Session,
} from '@/pages/images/use-edit-session'
import { ns, WorkError } from '@/pages/images/work-feedback'
import { formatDate } from '@/lib/utils'
import '@/pages/images/edit-studio.css'

const draft = layoutNs + 'draft.'
type History = NonNullable<ReturnType<typeof useEditList>['data']>

function Sync({ d, history }: { d: Session; history: History }) {
  const { t } = useTranslation()
  const [action, ask] = useState<'fork' | 'remove' | 'reload'>()
  const pending = d.blocked || d.save.isPending
  const error = d.save.error ?? d.current.error ?? d.remove.error
  const status = !d.online
    ? 'offline'
    : d.conflict
      ? 'conflict'
      : error
        ? 'failed'
        : d.pending
          ? 'saving'
          : d.id
            ? 'saved'
            : 'automatic'
  const Icon = !d.online
    ? CloudOff
    : d.conflict || error
      ? TriangleAlert
      : d.pending
        ? CloudUpload
        : CloudCheck
  const message = t(draft + status, { revision: d.row?.revision })
  return (
    <>
      <output
        className="edit-row edit-sync"
        data-warning={!d.online || d.conflict || !!error}
        title={message}
        aria-label={message}
      >
        <Icon className="size-icon-sm shrink-0" />
        <span className="truncate">{message}</span>
      </output>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={pending || d.pending || !d.id || d.current.isFetching}
        onClick={() => void d.current.refetch()}
        title={t(k + 'refresh')}
        aria-label={t(k + 'refresh')}
      >
        <RefreshCw />
      </Button>
      <ActionMenu>
        <ActionMenuTrigger asChild>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(draft + 'menu')}
            title={t(draft + 'menu')}
            disabled={pending}
          >
            <Ellipsis />
          </Button>
        </ActionMenuTrigger>
        <ActionMenuContent>
          <ActionMenuItem
            onSelect={() => d.s.leave.request(() => d.change(null))}
          >
            {t(k + 'new')}
          </ActionMenuItem>
          {history
            .filter((item) => item.id !== d.id)
            .map((item) => (
              <ActionMenuItem
                key={item.id}
                onSelect={() => d.s.leave.request(() => d.change(item.id))}
              >
                {t(draft + 'switch', {
                  time: formatDate(item.updated_at),
                  revision: item.revision,
                })}
              </ActionMenuItem>
            ))}
          {(d.id || d.pending) && (
            <ActionMenuItem disabled={!d.online} onSelect={() => ask('fork')}>
              {t(draft + 'fork')}
            </ActionMenuItem>
          )}
          {d.row && (
            <ActionMenuItem
              disabled={d.activity || d.pending || !d.online}
              onSelect={() => ask('remove')}
              danger
            >
              {t(draft + 'remove')}
            </ActionMenuItem>
          )}
        </ActionMenuContent>
      </ActionMenu>
      <ConfirmDialog
        open={!!action}
        title={t(draft + (action ?? 'reload'))}
        variant={action === 'fork' ? 'default' : 'destructive'}
        description={t(
          action === 'fork'
            ? k + 'forkHint'
            : draft + (action ?? 'reload') + 'Hint',
        )}
        onOpenChange={(v) => {
          if (!v) ask(undefined)
        }}
        confirmLabel={t(draft + (action ?? 'reload'))}
        onConfirm={() => {
          if (action === 'fork') void d.sync(true)
          if (action === 'reload') d.change(d.id)
          if (action === 'remove' && d.row)
            d.remove.mutate(d.row, { onSuccess: () => d.change(null) })
          ask(undefined)
        }}
      />
      {(!!error || d.conflict) && (
        <div className="edit-alert">
          {d.conflict ? (
            <p>{t(draft + 'conflict')}</p>
          ) : (
            <WorkError
              error={error}
              retry={() => {
                if (d.save.error) void d.sync()
                else if (d.remove.error) d.remove.reset()
                else void d.current.refetch()
              }}
            />
          )}
          {d.conflict && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => ask('reload')}
              >
                {t(draft + 'reload')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() => ask('fork')}
              >
                {t(draft + 'fork')}
              </Button>
            </>
          )}
        </div>
      )}
    </>
  )
}

function Content({ d }: { d: Session }) {
  const { t } = useTranslation()
  const m = useEditMarks(d)
  const [inspect, show] = useState<string>()
  const { active, item } = d
  const file = d.file(active.version_id)
  const candidate =
    item?.file_id ??
    (item?.accepted_version_id ? d.file(item.accepted_version_id) : undefined)
  const viewing = !!candidate && inspect !== item?.id
  const index = d.tasks.indexOf(active) + 1
  const number = d.number(active.version_id)
  const original = item?.original ?? active
  return (
    <div className="edit-body" onKeyDown={viewing ? undefined : m.shortcuts}>
      <div className="edit-desk">
        {file ? (
          viewing && candidate ? (
            <Candidate d={d} file={candidate} source={file} />
          ) : (
            <EditCanvas m={m} file={file} />
          )
        ) : (
          <div className="work-fallback" role="alert">
            {t(ns + 'errors.edit_export_required')}
          </div>
        )}
        <EditRail d={d} />
      </div>
      <aside className="edit-panel" aria-label={t(k + 'settings')}>
        <div className="edit-form">
          <div className="edit-row">
            <strong>{t(k + 'task', { n: index })}</strong>
            {number && <span className="work-index">{'V' + number}</span>}
            <span className="ml-auto text-xs text-fg-muted">
              {t(k + 'method.' + editMethod(active))}
            </span>
          </div>
          {item && (
            <Status
              key={item.id}
              d={d}
              item={item}
              viewing={viewing}
              toggle={() => show(viewing ? item.id : undefined)}
            />
          )}
          {!viewing && item?.state !== 'accepted' ? (
            <>
              <EditFields m={m} session={d} />
              <EditModel session={d} />
            </>
          ) : (
            !item?.stale && (
              <div className="edit-instructions">
                <p>{original.prompt}</p>
                {original.marks.map(
                  (mark, i) =>
                    mark.note && (
                      <p key={i}>
                        {i + 1}. {mark.note}
                      </p>
                    ),
                )}
              </div>
            )
          )}
        </div>
        <EditFooter d={d} />
      </aside>
    </div>
  )
}

function Editor({ history, ...scope }: EditScope & { history: History }) {
  const { t } = useTranslation()
  const d = useEditSession(scope)
  const { s } = d
  return (
    <>
      <header className="work-top edit-header">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t(layoutNs + 'back')}
          title={t(layoutNs + 'back')}
          disabled={d.busy}
          onClick={() => s.exitEdits()}
        >
          <ArrowLeft />
        </Button>
        <ModalTitle className="truncate text-base font-semibold">
          {t(k + 'open')}
        </ModalTitle>
        <span className="edit-title">{s.work.title || t(ns + 'untitled')}</span>
        {d.row && <DraftUsage draft={d.row.id} work={d.work} />}
        <Sync d={d} history={history} />
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={t('common.close')}
          disabled={d.busy}
          onClick={s.requestClose}
        >
          <X />
        </Button>
      </header>
      <ModalDescription className="sr-only">{t(k + 'intro')}</ModalDescription>
      {d.id && !d.row ? (
        <div className="edit-fallback">
          {d.current.isError ? (
            <Button type="button" size="sm" onClick={() => d.change(null)}>
              {t(k + 'new')}
            </Button>
          ) : (
            t('common.loading')
          )}
        </div>
      ) : (
        <Content d={d} key={d.active.id} />
      )}
      {d.offer && <EditApproval key={d.offer.plan_id} d={d} plan={d.offer} />}
    </>
  )
}

export function EditStudio(props: EditProps) {
  const { studio: s, entry } = props
  const { t } = useTranslation()
  const list = useEditList(s.work.id, entry.base)
  const [nav, navigate] = useState<{ id?: string | null; epoch: number }>({
    id: entry.edit_id,
    epoch: 0,
  })
  if (!list.data)
    return (
      <div className="edit-fallback">
        <ModalTitle>{t(k + 'open')}</ModalTitle>
        <ModalDescription className="sr-only">
          {t(k + 'intro')}
        </ModalDescription>
        {list.error ? (
          <WorkError error={list.error} retry={() => void list.refetch()} />
        ) : (
          t('common.loading')
        )}
        <Button type="button" variant="outline" onClick={() => s.exitEdits()}>
          {t(layoutNs + 'back')}
        </Button>
      </div>
    )
  return (
    <Editor
      {...props}
      key={nav.epoch}
      history={list.data}
      models={props.models.filter((m) => m.image_generation.edit_modes?.length)}
      initial={nav.id === undefined ? list.data[0]?.id : (nav.id ?? undefined)}
      fork={nav.id === null}
      change={(id) => {
        if (id === undefined) void list.refetch()
        navigate((old) => ({ id, epoch: old.epoch + 1 }))
      }}
    />
  )
}

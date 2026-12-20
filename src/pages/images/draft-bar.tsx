import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CloudCheck,
  CloudOff,
  CloudUpload,
  Ellipsis,
  History,
  TriangleAlert,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { ns } from '@/pages/images/work-feedback'
import type { StudioDraft } from '@/pages/images/use-studio-draft'

export const layoutNs = ns + 'layout.'

export function DraftBar({
  draft: d,
  disabled,
  remoteConflict = false,
  hasCandidate = !!d.confirmed?.candidate,
}: {
  draft: StudioDraft
  disabled: boolean
  remoteConflict?: boolean
  hasCandidate?: boolean
}) {
  const { t, i18n } = useTranslation()
  const [action, ask] = useState<'reload' | 'remove' | 'fork'>()
  const fork = () => (hasCandidate ? ask('fork') : d.fork())
  const {
    confirmed,
    unsynced,
    invalid,
    list,
    conflict,
    online,
    failure,
    synced,
  } = d
  const current = d.current
  const changed = conflict || remoteConflict
  const canRestore = !!current && !confirmed && !unsynced && !failure
  const error = !!failure || list.isError
  const idle = !confirmed && !unsynced && !canRestore && !error && !d.busy
  const blocked = disabled || d.busy || d.writing || !online
  const status =
    idle && online
      ? 'automatic'
      : !online
        ? 'offline'
        : changed
          ? 'conflict'
          : invalid
            ? 'invalidTitle'
            : error
              ? 'failed'
              : canRestore
                ? 'available'
                : synced
                  ? 'saved'
                  : 'saving'
  const Icon = !online
    ? CloudOff
    : changed || error || invalid
      ? TriangleAlert
      : canRestore
        ? History
        : synced || idle
          ? CloudCheck
          : CloudUpload
  const date = (time: string) =>
    new Date(time).toLocaleString(i18n.language, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  const message = t(layoutNs + 'draft.' + status, {
    revision: confirmed?.revision,
    time: list.data?.[0] ? date(list.data[0].updated_at) : '',
  })
  return (
    <div
      className="work-draft"
      data-warning={changed || !online || error || invalid}
    >
      <output title={message}>
        <Icon className="size-icon-sm shrink-0" />
        {message}
      </output>
      {canRestore && (
        <Button
          size="sm"
          variant="ghost"
          type="button"
          disabled={blocked}
          onClick={() => d.restore(current)}
        >
          {t(layoutNs + 'draft.resume')}
        </Button>
      )}
      {changed && (
        <>
          {current && (
            <Button
              size="sm"
              variant="ghost"
              type="button"
              disabled={blocked}
              onClick={() => ask('reload')}
            >
              {t(layoutNs + 'draft.reload')}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={blocked || invalid}
            onClick={fork}
          >
            {t(layoutNs + 'draft.fork')}
          </Button>
        </>
      )}
      {error && !changed && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={blocked || invalid}
          onClick={
            list.isError && !failure ? () => void list.refetch() : d.retry
          }
        >
          {t('common.retry')}
        </Button>
      )}
      {!changed && (confirmed || (list.data?.length ?? 0) > 1) && (
        <ActionMenu>
          <ActionMenuTrigger asChild>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={t(layoutNs + 'draft.menu')}
              title={t(layoutNs + 'draft.menu')}
              disabled={blocked || unsynced}
            >
              <Ellipsis />
            </Button>
          </ActionMenuTrigger>
          <ActionMenuContent className="max-h-64 overflow-y-auto">
            {d.live.template && (
              <ActionMenuItem onSelect={d.startNew}>
                {t(ns + 'template.fresh')}
              </ActionMenuItem>
            )}
            {list.data
              ?.filter((item) => item.id !== confirmed?.id)
              .map((item) => (
                <ActionMenuItem
                  key={item.id}
                  onSelect={() => d.restore(item.id)}
                >
                  {t(layoutNs + 'draft.switch', {
                    time: date(item.updated_at),
                    revision: item.revision,
                  })}
                </ActionMenuItem>
              ))}
            {confirmed && (
              <>
                <ActionMenuItem onSelect={fork}>
                  {t(layoutNs + 'draft.fork')}
                </ActionMenuItem>
                <ActionMenuItem onSelect={() => ask('remove')}>
                  {t(layoutNs + 'draft.remove')}
                </ActionMenuItem>
              </>
            )}
          </ActionMenuContent>
        </ActionMenu>
      )}
      <ConfirmDialog
        open={!!action}
        title={t(layoutNs + 'draft.' + (action ?? 'reload'))}
        description={t(layoutNs + 'draft.' + (action ?? 'reload') + 'Hint')}
        confirmLabel={t(layoutNs + 'draft.' + (action ?? 'reload'))}
        onOpenChange={(open) => {
          if (!open) ask(undefined)
        }}
        onConfirm={() => {
          if (action === 'remove') d.remove()
          else if (action === 'fork') d.fork()
          else if (current) d.restore(current)
          ask(undefined)
        }}
        variant={action === 'fork' ? 'default' : 'destructive'}
      />
    </div>
  )
}

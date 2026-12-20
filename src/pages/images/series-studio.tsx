import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ChevronRight,
  CloudOff,
  FileInput,
  FolderOpen,
  History,
  LoaderCircle,
  Redo2,
  Undo2,
  X,
} from 'lucide-react'
import { APIError } from '@/api/client'
import type { ImageSeries, SeriesSheet } from '@/api/image-series'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { useSeriesRecord } from '@/hooks/use-series-request'
import { ProjectShelf } from '@/pages/images/series-assets'
import { SeriesDialog, SeriesIcon } from '@/pages/images/series-controls'
import { SeriesReview, SeriesResults } from '@/pages/images/series-delivery'
import { SeriesFieldDialog } from '@/pages/images/series-field'
import { SeriesImportDialog } from '@/pages/images/series-import-dialog'
import { SeriesInspector } from '@/pages/images/series-inspector'
import { layoutKey, sk, validName } from '@/pages/images/series-sheet'
import { SeriesStage } from '@/pages/images/series-stage'
import {
  useSeriesStudio,
  type SeriesStudio,
} from '@/pages/images/use-series-studio'
import type { Studio } from '@/pages/images/use-version-studio'
import { ns, WorkError } from '@/pages/images/work-feedback'
import '@/pages/images/layout-studio.css'
import '@/pages/images/series.css'

type Props = {
  studio: Studio
  id: string
  close: () => void
  openVersion: (id: string) => void
  fork: (template: string, copy: SeriesSheet) => void
  copying: boolean
  error: unknown
  returnFocus?: HTMLElement | null
}
function Sync({ s }: { s: SeriesStudio }) {
  const { t } = useTranslation()
  const { doc } = s
  const icon = !s.online ? (
    <CloudOff />
  ) : doc.synced ? (
    <Check />
  ) : doc.problem || doc.save.isError ? null : (
    <LoaderCircle className="animate-spin motion-reduce:animate-none" />
  )
  const key = !s.online
    ? 'offline'
    : doc.synced
      ? 'saved'
      : doc.problem || doc.save.isError
        ? 'failed'
        : 'saving'
  return (
    <output className="series-sync">
      {icon}
      {t(layoutKey + 'draft.' + key, { revision: s.saved.revision })}
    </output>
  )
}
function Toolbar({
  heading,
  s,
  exit,
  disabled,
}: {
  heading: RefObject<HTMLHeadingElement | null>
  s: SeriesStudio
  exit: () => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const { doc, locked } = s
  return (
    <header className="series-header">
      <div className="series-title">
        <ModalTitle ref={heading} tabIndex={-1} className="outline-hidden">
          {t(sk + 'title')}
        </ModalTitle>
        <Input
          inputSize="sm"
          maxLength={80}
          aria-label={t(sk + 'name')}
          aria-invalid={!validName(doc.sheet.name)}
          value={doc.sheet.name}
          disabled={locked}
          onChange={(e) =>
            doc.patch({ ...doc.sheet, name: e.target.value }, 'name')
          }
        />
        <ModalDescription className="sr-only">
          {t(sk + 'hint', { name: s.saved.template_name })}
        </ModalDescription>
      </div>
      <Sync s={s} />
      <div className="series-tools">
        <SeriesIcon
          label={t(ns + 'undo')}
          disabled={!doc.undo}
          action={() => doc.undo?.()}
        >
          <Undo2 />
        </SeriesIcon>
        <SeriesIcon
          label={t(ns + 'redo')}
          disabled={!doc.redo}
          action={() => doc.redo?.()}
        >
          <Redo2 />
        </SeriesIcon>
        {s.withAssets && (
          <SeriesIcon
            label={t(sk + 'assets')}
            disabled={locked || doc.dirty}
            action={() => s.open('shelf')}
          >
            <FolderOpen />
          </SeriesIcon>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={locked}
          onClick={() => s.open('import')}
        >
          <FileInput />
          {t(sk + 'import')}
        </Button>
      </div>
      <div className="series-close">
        <SeriesIcon label={t('common.close')} disabled={disabled} action={exit}>
          <X />
        </SeriesIcon>
      </div>
    </header>
  )
}
function DeliveryBar({ s }: { s: SeriesStudio }) {
  const { t } = useTranslation()
  const { selected, complete, canReview, blocked, doc } = s
  const first = blocked[0]
  const failed = s.rows.find((r) => s.proofs.get(r.id)?.isError)
  return (
    <footer className="series-footer">
      <div className="series-stats">
        <strong>
          {t(sk + 'count', {
            count: selected.length,
            total: s.rows.length * 3,
          })}
        </strong>
        <span>{t(sk + 'zero')}</span>
      </div>
      <div className="series-actions">
        {first && doc.synced && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-danger-fg"
            disabled={s.locked}
            onClick={() => s.locate(first)}
          >
            {t(sk + 'problems', { count: blocked.length })}
          </Button>
        )}
        {failed ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!s.ready}
            onClick={() => void s.refresh()}
          >
            {t(sk + 'recheck')}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!s.ready || s.checkingAll}
            onClick={() => (complete ? s.includePassed() : s.checkAll())}
          >
            {t(sk + (complete ? 'checkPassed' : 'checkAll'))}
          </Button>
        )}
        {s.runId && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!doc.synced || s.delivery.mutation.isPending}
            onClick={() => s.open('results')}
          >
            <History />
            {t(sk + (s.activeRun ? 'progress' : 'results'))}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          disabled={!canReview}
          onClick={() => s.open('review')}
        >
          {t(sk + 'review')}
          <ChevronRight />
        </Button>
      </div>
    </footer>
  )
}
function Editor(props: Props & { saved: ImageSeries; reload: () => void }) {
  const { t } = useTranslation()
  const { close, studio, copying, saved, returnFocus } = props
  const heading = useRef<HTMLHeadingElement>(null)
  const s = useSeriesStudio(saved, studio)
  const { doc, panel, open } = s
  const [closing, finish] = useState(false)
  const { dirty, save, problem, synced } = doc
  const conflict = save.error instanceof APIError && save.error.status === 412
  const pending =
    copying || s.delivery.mutation.isPending || s.delivery.pack.isPending
  function exit() {
    if (pending) return
    if (dirty || save.isPending) {
      if (problem || save.isError || !s.online) open('discard')
      else {
        doc.flush()
        finish(true)
      }
    } else close()
  }
  useEffect(() => {
    if (closing && synced) close()
  }, [closing, synced, close])
  const closePending = closing && !save.isError && s.online && !problem
  const back = () => open(undefined)
  return (
    <ModalRoot
      open
      onOpenChange={(value, event) => {
        if (!value) {
          event.cancel()
          if (!panel && !s.field) exit()
        }
      }}
    >
      <ModalContent
        className="series-studio flex max-w-none flex-col overflow-hidden max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none"
        initialFocus={heading}
        returnFocus={returnFocus}
        onKeyDown={(e) => {
          if (!e.currentTarget.contains(e.target as Node)) return
          if (e.key !== 'Escape') e.stopPropagation()
          if (
            e.defaultPrevented ||
            e.nativeEvent.isComposing ||
            !(e.ctrlKey || e.metaKey) ||
            e.key.toLowerCase() !== 'z' ||
            (e.target as HTMLElement).closest(
              'textarea,input,[contenteditable]',
            )
          )
            return
          e.preventDefault()
          if (e.shiftKey) doc.redo?.()
          else doc.undo?.()
        }}
      >
        <Toolbar
          heading={heading}
          s={s}
          exit={exit}
          disabled={pending || closePending}
        />
        {(problem || save.isError || !!props.error || !s.online) && (
          <div className="series-banner">
            {problem && <p role="alert">{t(sk + problem)}</p>}
            {!s.online && <p>{t(layoutKey + 'draft.offline')}</p>}
            {save.isError && (
              <>
                {conflict ? (
                  <p role="alert">{t(layoutKey + 'draft.conflict')}</p>
                ) : (
                  <WorkError
                    error={save.error}
                    retry={() => {
                      finish(false)
                      doc.retry()
                    }}
                  />
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={copying}
                  onClick={() => open('reload')}
                >
                  {t(layoutKey + 'draft.reload')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!!problem || copying || !s.online}
                  onClick={() => props.fork(saved.template_id, doc.sheet)}
                >
                  {t(layoutKey + 'draft.fork')}
                </Button>
              </>
            )}
            {!!props.error && <WorkError error={props.error} />}
          </div>
        )}
        <div className="series-body" inert={copying || closePending}>
          <SeriesStage s={s} />
          <SeriesInspector s={s} />
        </div>
        <DeliveryBar s={s} />
        {s.field && <SeriesFieldDialog s={s} field={s.field} />}
        {panel === 'import' && (
          <SeriesImportDialog
            sheet={doc.sheet}
            fields={saved.fields}
            close={back}
            apply={s.replace}
          />
        )}
        {panel === 'shelf' && (
          <ProjectShelf work={saved.artwork_id} close={back} doc={doc} />
        )}
        {panel === 'review' && <SeriesReview s={s} />}
        {panel === 'results' && (
          <SeriesResults s={s} openVersion={props.openVersion} />
        )}
        {panel === 'remove' && (
          <ConfirmDialog
            open
            variant="destructive"
            title={t(sk + 'deleteRow')}
            description={t(sk + 'removeRow', { name: s.row.alias })}
            confirmLabel={t('common.delete')}
            onOpenChange={(v) => {
              if (!v) back()
            }}
            onConfirm={s.remove}
          />
        )}
        {panel === 'discard' && (
          <ConfirmDialog
            open
            variant="destructive"
            title={t(sk + 'discardTitle')}
            description={t(sk + 'discardHint')}
            confirmLabel={t(sk + 'discard')}
            onOpenChange={(v) => {
              if (!v) {
                finish(false)
                back()
              }
            }}
            onConfirm={close}
          />
        )}
        {panel === 'reload' && (
          <ConfirmDialog
            open
            title={t(layoutKey + 'draft.reload')}
            description={t(layoutKey + 'draft.reloadHint')}
            confirmLabel={t(layoutKey + 'draft.reload')}
            onOpenChange={(v) => {
              if (!v) back()
            }}
            onConfirm={() => {
              back()
              props.reload()
            }}
          />
        )}
      </ModalContent>
    </ModalRoot>
  )
}
export function SeriesEditor(props: Props) {
  const { t } = useTranslation()
  const record = useSeriesRecord(props.studio.work.id, props.id)
  const [epoch, reset] = useState(0)
  async function reload() {
    const fresh = await record.refetch()
    if (fresh.isSuccess) reset((n) => n + 1)
  }
  if (!record.data)
    return (
      <SeriesDialog
        title={t(sk + 'title')}
        hint={t(sk + 'openHint')}
        close={props.close}
      >
        {record.isError ? (
          <WorkError error={record.error} retry={() => void record.refetch()} />
        ) : (
          <output>{t('common.loading')}</output>
        )}
      </SeriesDialog>
    )
  return (
    <Editor
      key={epoch}
      {...props}
      saved={record.data}
      error={props.error ?? record.error}
      reload={() => void reload()}
    />
  )
}

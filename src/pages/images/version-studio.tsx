import { useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import type { ArtworkDetail, ArtworkSupport } from '@/api/image-artworks'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { lazyPanel } from '@/components/ui/lazy-panel'
import {
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { useWork } from '@/hooks/use-artwork-request'
import type { StudioTarget } from '@/pages/images/use-artwork-entry'
import type { Drawing } from '@/pages/images/use-drawing'
import { useVersionStudio } from '@/pages/images/use-version-studio'
import { VersionStrip } from '@/pages/images/version-strip'
import { VersionView } from '@/pages/images/version-view'
import { DraftBar } from '@/pages/images/draft-bar'
import { StudioActions } from '@/pages/images/studio-actions'
import { WorkRemoval } from '@/pages/images/work-removal'
import { ns, WorkError } from '@/pages/images/work-feedback'
import '@/pages/images/version-studio.css'

const Editor = lazyPanel(async () => ({
  default: (await import('@/pages/images/layer-editor')).LayerEditor,
}))
const Edits = lazyPanel(async () => ({
  default: (await import('@/pages/images/edit-studio')).EditStudio,
}))
const Layout = lazyPanel(async () => ({
  default: (await import('@/pages/images/layout-studio')).LayoutStudio,
}))
const Compare = lazyPanel(async () => ({
  default: (await import('@/pages/images/artwork-compare')).ArtworkCompare,
}))
type Props = { drawing: Drawing; target: StudioTarget; support: ArtworkSupport }

function Workspace({
  drawing,
  target,
  work,
  support,
}: { work: ArtworkDetail } & Props) {
  const { t } = useTranslation()
  const s = useVersionStudio(
    work,
    drawing,
    support,
    target.version_id,
    target.draft_id,
    target.edit_id
      ? { edit_id: target.edit_id, task_id: target.task_id }
      : undefined,
  )
  const [sorting, setSorting] = useState(false)
  const status = s.isBusy
    ? t(s.rendering ? ns + 'rendering' : 'common.loading')
    : s.comparing
      ? t(ns + 'compareHint')
      : s.dirty
        ? t(ns + 'unsaved')
        : !support.write
          ? t(ns + 'errors.readOnly')
          : s.notice
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.defaultPrevented ||
      sorting ||
      s.edits ||
      (s.draft.active && !s.draft.live.template) ||
      s.comparing ||
      s.title !== undefined ||
      event.nativeEvent.isComposing ||
      s.isBusy ||
      (!s.layers && !s.draft.live.template) ||
      !(event.target instanceof HTMLElement) ||
      !event.currentTarget.contains(event.target) ||
      event.target.closest('input,textarea,[contenteditable]')
    )
      return
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase()
      if (key === 's' || key === 'z' || key === 'y') {
        event.preventDefault()
        if (s.draft.active && s.draft.live.template) {
          if (key !== 's')
            (key === 'z' && !event.shiftKey ? s.draft.undo : s.draft.redo)?.()
        } else if (key === 's') s.save()
        else
          s.state.edit({
            type: key === 'z' && !event.shiftKey ? 'undo' : 'redo',
          })
      }
    }
  }
  return (
    <ModalRoot
      open
      onOpenChange={(open, event) => {
        if (open) return
        if (sorting) {
          event.cancel()
          if (event.reason === 'escape-key') event.allowPropagation()
          return
        }
        s.requestClose()
      }}
    >
      <ModalContent
        className="work-studio flex max-w-none flex-col overflow-hidden max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none"
        onKeyDown={(event) => {
          // While sorting, dnd-kit handles the document-level arrow/Escape
          // events that a modal would otherwise consume.
          if (
            sorting &&
            (event.key.startsWith('Arrow') || event.key === 'Escape')
          )
            event.preventBaseUIHandler()
          else keys(event)
        }}
      >
        {s.edits ? (
          <Edits
            key={s.edits.base}
            studio={s}
            entry={s.edits}
            models={drawing.models}
            preferred={drawing.model?.id}
          />
        ) : s.draft.active ? (
          <Layout studio={s} models={drawing.models} />
        ) : (
          <>
            <StudioActions studio={s} />
            {s.draft.enabled && (
              <DraftBar draft={s.draft} disabled={s.isBusy || s.comparing} />
            )}
            <ModalDescription className="sr-only">
              {t(ns + 'studioHint')}
            </ModalDescription>
            {!!s.failure && !s.removing && (
              <div className="work-banner">
                <WorkError error={s.failure} />
              </div>
            )}
            {status && (s.comparing || !s.layers) && (
              <div className="work-banner">
                <output>{status}</output>
                {s.comparing && (
                  <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    onClick={() => s.setComparing(false)}
                  >
                    {t('common.cancel')}
                  </Button>
                )}
              </div>
            )}
            <div className="work-body">
              {s.current.isError && !s.version ? (
                <div className="work-fallback">
                  <WorkError
                    error={s.current.error}
                    retry={() => void s.current.refetch()}
                  />
                </div>
              ) : !s.version ? (
                <output className="work-fallback">
                  {t(s.id ? 'common.loading' : ns + 'noVersions')}
                </output>
              ) : s.layers ? (
                <Editor
                  key={s.version.version_id}
                  original={s.layers}
                  sorting={setSorting}
                  textGuard={s.leave}
                  target={s.version}
                  support={support}
                  status={s.comparing ? '' : status}
                  state={s.state}
                  locked={s.isBusy || s.comparing}
                />
              ) : (
                <VersionView
                  key={s.version.version_id}
                  version={s.version}
                  info={s.selected}
                  busy={s.isBusy || s.title !== undefined}
                  allowed={s.allowed}
                  handoff={s.handoff}
                />
              )}
            </div>
            <VersionStrip
              work={work}
              selected={s.selected}
              timeline={s.timeline}
              choose={s.choose}
              disabled={s.isBusy}
            />
          </>
        )}
        {s.removing && (
          <WorkRemoval
            work={work.id}
            version={s.removing === 'version' ? s.id : undefined}
            pending={s.isBusy}
            close={() => s.askRemove(undefined)}
            remove={s.remove}
            error={s.failure}
          />
        )}
        <ConfirmDialog
          open={s.leave.open}
          title={t(ns + 'discard')}
          description={t(ns + 'discardHint')}
          confirmLabel={t(ns + 'discardConfirm')}
          variant="destructive"
          onOpenChange={(open) => {
            if (!open) s.leave.cancel()
          }}
          onConfirm={s.leave.confirm}
        />
        {s.pair && (
          <Compare
            pair={s.pair}
            close={() => s.compare(undefined)}
            start={
              s.allowed.includes('base') && !s.dirty && s.title === undefined
                ? ({ origin }) => {
                    if (!origin) return
                    s.compare(undefined)
                    s.requestClose()
                    drawing.branch(origin)
                  }
                : undefined
            }
          />
        )}
      </ModalContent>
    </ModalRoot>
  )
}

export function VersionStudio(props: Props) {
  const { t } = useTranslation()
  const query = useWork(props.target.artwork_id)
  const close = () => props.drawing.studio.open(undefined)
  if (query.data)
    return (
      <Workspace key={props.target.draft_id} {...props} work={query.data} />
    )
  return (
    <ModalRoot
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <ModalContent className="grid max-w-md gap-space-sm p-space-lg">
        <div className="flex items-center justify-between">
          <ModalTitle className="text-base font-semibold">
            {t(ns + 'versions')}
          </ModalTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('common.close')}
            onClick={close}
          >
            <X />
          </Button>
        </div>
        {query.isError ? (
          <WorkError error={query.error} retry={() => void query.refetch()} />
        ) : (
          <output>{t('common.loading')}</output>
        )}
      </ModalContent>
    </ModalRoot>
  )
}

import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  Check,
  Grid2x2,
  FolderOpen,
  LayoutTemplate,
  LockKeyhole,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { ImageTemplate, TemplateDesign } from '@/api/image-layouts'
import type { SeriesSummary, SeriesSheet } from '@/api/image-series'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  ModalContent,
  ModalTitle,
  ModalRoot,
  ModalDescription,
} from '@/components/ui/modal-primitives'
import { useSeriesLibrary } from '@/hooks/use-series-request'
import { sk } from '@/pages/images/series-sheet'
import { useTemplateRequests } from '@/hooks/use-layout-request'
import { imageOwner } from '@/hooks/use-image-generation-request'
import { createSubmissionIds } from '@/lib/submission-ids'
import { TemplateForm, TemplateImage } from '@/pages/images/template-form'
import type { Studio } from '@/pages/images/use-version-studio'
import { ns, WorkError } from '@/pages/images/work-feedback'
import { useAuthStore } from '@/stores/auth'
import '@/pages/images/templates.css'

const Editor = lazyPanel(async () => ({
  default: (await import('@/pages/images/series-studio')).SeriesEditor,
}))
const Shelf = lazyPanel(async () => ({
  default: (await import('@/pages/images/series-assets')).ProjectShelf,
}))
const key = ns + 'template.'
export function TemplateLibrary({
  studio: s,
  close,
}: {
  studio: Studio
  close: () => void
}) {
  const { t, i18n } = useTranslation()
  const [creating, create] = useState(false)
  const [saved, highlight] = useState<string>()
  const [removal, remove] = useState<ImageTemplate>()
  const [ids] = useState(() => createSubmissionIds<unknown>())
  const lock = useRef(false)
  const { draft, work } = s
  const { list, mutation, owner } = useTemplateRequests(work.id)
  const enabled = !!s.support.series
  const series = useSeriesLibrary(work.id, enabled)
  const [editing, select] = useState<string>()
  const [shelf, showShelf] = useState(false)
  const [discard, ask] = useState<SeriesSummary>()
  const [anchor, focus] = useState<HTMLElement>()
  const busy = mutation.isPending || series.mutation.isPending
  const disabled = busy || draft.unsynced || !draft.online
  function newSeries(template: string, copy?: SeriesSheet) {
    if (disabled || s.isBusy) return
    series.mutation.mutate(
      { action: 'create', template, copy },
      {
        onSuccess: (data) => {
          if (data && owner === imageOwner(useAuthStore.getState()))
            select(data.id)
        },
      },
    )
  }
  const canSave =
    !!s.id &&
    !draft.live.template &&
    !draft.unsynced &&
    !draft.invalid &&
    !draft.failure &&
    (!draft.confirmed?.candidate || draft.confirmed.candidate.accepted)
  type Command = Parameters<typeof mutation.mutateAsync>[0]
  async function execute(command: Command, identity: unknown) {
    if (lock.current || !draft.online || draft.unsynced || s.isBusy) return
    lock.current = true
    s.setSubmitting(true)
    try {
      const result = await mutation.mutateAsync(command)
      if (owner !== imageOwner(useAuthStore.getState())) return
      ids.confirm(identity)
      if (result.action === 'apply') {
        close()
        s.openTemplateDraft(result.draft.base_version_id, result.draft.id)
      } else if (result.action === 'save') {
        highlight(result.template.id)
        create(false)
      } else remove(undefined)
    } catch {
      // The local mutation error stays visible. Keep the key on ambiguous writes.
    } finally {
      lock.current = false
      s.setSubmitting(false)
    }
  }
  function save(design: TemplateDesign) {
    if (!s.id || !canSave) return
    const { confirmed, live } = draft
    const seed = ids.request([work.id, s.id, live])
    const identity = [
      work.id,
      s.id,
      confirmed?.id ?? seed,
      confirmed?.revision,
      design,
    ]
    void execute(
      {
        action: 'save',
        base: s.id,
        design,
        draft: confirmed,
        state: live,
        seed,
        request: ids.request(identity),
      },
      identity,
    )
  }
  function apply(template: ImageTemplate) {
    const identity = ['apply', template.id]
    void execute(
      { action: 'apply', template, request: ids.request(identity) },
      identity,
    )
  }
  const start = (value: boolean) => {
    mutation.reset()
    create(value)
    highlight(undefined)
  }
  return (
    <ModalRoot
      open
      onOpenChange={(open, event) => {
        if (open) return
        if (busy || lock.current || editing || shelf || discard) {
          event.cancel()
          return
        }
        if (creating) {
          event.cancel()
          start(false)
        } else close()
      }}
    >
      <ModalContent
        className={
          enabled
            ? 'template-dialog flex max-w-2xl flex-col overflow-hidden'
            : 'template-dialog flex max-w-xl flex-col overflow-hidden'
        }
      >
        <header className="template-header">
          <div className="min-w-0">
            <ModalTitle className="flex items-center gap-space-sm text-base font-semibold">
              <LayoutTemplate className="size-icon-md" />
              {t(key + (creating ? 'save' : 'library'))}
            </ModalTitle>
            <ModalDescription className="mt-space-xs text-xs text-fg-muted">
              {t(key + (creating ? 'freezeHint' : 'libraryHint'))}
            </ModalDescription>
          </div>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t('common.close')}
            disabled={busy}
            onClick={close}
          >
            <X />
          </Button>
        </header>
        {mutation.isError && !removal && (
          <div className="template-message">
            <WorkError error={mutation.error} />
          </div>
        )}
        {creating ? (
          <TemplateForm
            studio={s}
            pending={busy}
            save={save}
            cancel={() => start(false)}
          />
        ) : (
          <>
            <div className="template-body">
              {saved && (
                <output className="template-saved">
                  <Check />
                  {t(key + 'created')}
                </output>
              )}
              {enabled && series.list.isError && (
                <WorkError
                  error={series.list.error}
                  retry={() => void series.list.refetch()}
                />
              )}
              {series.mutation.isError && !editing && !discard && (
                <WorkError error={series.mutation.error} />
              )}
              {s.support.project_assets && (
                <div className="flex flex-wrap items-center justify-between gap-space-xs">
                  <p>{t(sk + 'libraryHint')}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    onClick={() => showShelf(true)}
                  >
                    <FolderOpen />
                    {t(sk + 'assets')}
                  </Button>
                </div>
              )}
              {list.isPending && <output>{t('common.loading')}</output>}
              {list.isError && (
                <WorkError
                  error={list.error}
                  retry={() => void list.refetch()}
                />
              )}
              {list.data?.length === 0 && (
                <section className="template-blank">
                  <div className="template-formats" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </div>
                  <strong>{t(key + 'empty')}</strong>
                  <p>{t(key + 'start')}</p>
                </section>
              )}
              {!!list.data?.length && (
                <ul className="grid gap-space-sm">
                  {list.data.map((item) => {
                    const source =
                      s.timeline.items.find(
                        (v) => v.id === item.base_version_id,
                      ) ??
                      work.versions.items.find(
                        (v) => v.id === item.base_version_id,
                      )
                    const date = new Date(item.created_at).toLocaleDateString(
                      i18n.language,
                    )
                    return (
                      <li
                        key={item.id}
                        className="template-card"
                        data-new={saved === item.id}
                      >
                        <TemplateImage id={source?.thumbnail_file_id} />
                        <div className="min-w-0">
                          <strong className="block truncate" title={item.name}>
                            {item.name}
                          </strong>
                          <p>
                            {[
                              source ? 'V' + source.number : date,
                              t(key + 'fieldCount', {
                                count: item.fields.length,
                              }),
                              item.has_background ? t(key + 'included') : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          <span className="flex items-center gap-space-2xs text-xs text-fg-muted">
                            <LockKeyhole className="size-icon-xs" />
                            {t(key + 'fixedCount', {
                              count: item.protected_count,
                            })}
                          </span>
                        </div>
                        <div className="flex items-center gap-space-xs">
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={busy}
                            aria-label={t(key + 'deleteName', {
                              name: item.name,
                            })}
                            onClick={() => {
                              mutation.reset()
                              remove(item)
                            }}
                          >
                            <Trash2 />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={saved === item.id ? 'default' : 'outline'}
                            aria-label={t(key + 'applyName', {
                              name: item.name,
                            })}
                            disabled={busy || draft.unsynced || !draft.online}
                            onClick={() => apply(item)}
                          >
                            {t(key + 'apply')}
                            {!enabled && <ArrowRight />}
                          </Button>
                          {enabled && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={disabled}
                              aria-label={t(sk + 'makeName', {
                                name: item.name,
                              })}
                              onClick={(e) => {
                                focus(e.currentTarget)
                                newSeries(item.id)
                              }}
                            >
                              <Grid2x2 />
                              {t(sk + 'make')}
                            </Button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              {enabled && !!series.list.data?.length && (
                <section className="grid gap-space-sm">
                  <h3 className="template-heading">
                    <Grid2x2 />
                    {t(sk + 'drafts')}
                  </h3>
                  {series.list.data.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-space-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <strong title={item.name} className="block truncate">
                          {item.name}
                        </strong>
                        <p>
                          {t(sk + 'draftInfo', {
                            count: item.count,
                            revision: item.revision,
                          }) +
                            ' · ' +
                            new Date(item.updated_at).toLocaleString(
                              i18n.language,
                            )}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        disabled={disabled}
                        aria-label={t(sk + 'removeName', { name: item.name })}
                        onClick={() => {
                          series.mutation.reset()
                          ask(item)
                        }}
                      >
                        <Trash2 />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={disabled}
                        aria-label={t(sk + 'resumeName', { name: item.name })}
                        onClick={(e) => {
                          focus(e.currentTarget)
                          series.mutation.reset()
                          select(item.id)
                        }}
                      >
                        {t(sk + 'resume')}
                        <ArrowRight />
                      </Button>
                    </div>
                  ))}
                </section>
              )}
              {!canSave && (
                <p>
                  {t(key + (draft.live.template ? 'instanceHint' : 'resolve'))}
                </p>
              )}
            </div>
            <footer className="template-footer">
              <Button
                variant="outline"
                type="button"
                disabled={busy}
                onClick={close}
              >
                {t('common.close')}
              </Button>
              {!draft.live.template && (
                <Button
                  type="button"
                  disabled={busy || !canSave}
                  onClick={() => start(true)}
                >
                  <Plus />
                  {t(key + 'save')}
                </Button>
              )}
            </footer>
          </>
        )}
        {editing && enabled && (
          <Editor
            key={owner + editing}
            returnFocus={anchor}
            studio={s}
            id={editing}
            close={() => {
              series.mutation.reset()
              select(undefined)
            }}
            openVersion={(id) => {
              close()
              s.choose(id)
            }}
            fork={newSeries}
            copying={series.mutation.isPending}
            error={series.mutation.error}
          />
        )}
        {shelf && s.support.project_assets && (
          <Shelf work={work.id} close={() => showShelf(false)} />
        )}
        {discard && (
          <ConfirmDialog
            open
            title={t(sk + 'removeName', { name: discard.name })}
            description={t(sk + 'removeHint')}
            variant="destructive"
            pending={busy}
            confirmLabel={t('common.delete')}
            onOpenChange={(value) => {
              if (!value && !busy) {
                ask(undefined)
                series.mutation.reset()
              }
            }}
            onConfirm={() =>
              series.mutation.mutate(
                { action: 'remove', item: discard },
                { onSuccess: () => ask(undefined) },
              )
            }
          >
            {series.mutation.isError && (
              <WorkError error={series.mutation.error} />
            )}
          </ConfirmDialog>
        )}
        {removal && (
          <ConfirmDialog
            open
            title={t(key + 'deleteName', { name: removal.name })}
            description={t(key + 'deleteHint')}
            variant="destructive"
            pending={busy}
            confirmLabel={t('common.delete')}
            onOpenChange={(open) => {
              if (!open && !busy) {
                remove(undefined)
                mutation.reset()
              }
            }}
            onConfirm={() => {
              const identity = ['remove', removal.id]
              void execute(
                {
                  action: 'remove',
                  id: removal.id,
                  request: ids.request(identity),
                },
                identity,
              )
            }}
          >
            {mutation.isError && <WorkError error={mutation.error} />}
          </ConfirmDialog>
        )}
      </ModalContent>
    </ModalRoot>
  )
}

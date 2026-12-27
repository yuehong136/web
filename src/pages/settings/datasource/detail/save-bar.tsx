import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useFormState } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useFormInstance } from '@/components/dynamic-form'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { playExit } from '@/components/ui/exit-picture'
import { dockMotionClass } from '@/components/ui/overlay-motion'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { cn } from '@/lib/utils'
import { VIEW_FIELDS } from '../constants/form-values'
import { DataSourceStatus } from '../types'
import { SETTINGS_HEADING } from './section-id'

const settingsHeading = () => document.getElementById(SETTINGS_HEADING)

/** What saving does to the syncing itself: it always starts a fresh run. */
function saveNote(status: DataSourceStatus, linked?: boolean) {
  if (linked === false) return 'datasource.sync.saveNote.unlinked'
  switch (status) {
    case DataSourceStatus.PENDING:
      return 'datasource.sync.saveNote.first'
    case DataSourceStatus.RUNNING:
      return 'datasource.sync.saveNote.running'
    case DataSourceStatus.PAUSED:
      return 'datasource.sync.saveNote.paused'
    default:
      return 'datasource.sync.saveNote.other'
  }
}

/**
 * Save and discard for the form it is in, docked at the bottom edge of the
 * page while there is something to save, and the questions asked before edits
 * are lost.
 */
export function SaveBar({
  formId,
  dock,
  status,
  linked,
  savedValues,
  saving,
  onDirtyChange,
  onDiscard,
}: {
  formId: string
  /** Belongs to the page, so the bar is in reach above the form too. */
  dock: HTMLElement | null
  status: DataSourceStatus
  /** False when no knowledge base would receive anything. */
  linked?: boolean
  /** What the last save stored; the form starts over from it. */
  savedValues?: Record<string, unknown>
  saving: boolean
  onDirtyChange: (dirty: boolean) => void
  /** For what a field holds besides its value in the form. */
  onDiscard?: () => void
}) {
  const { t } = useTranslation()
  const form = useFormInstance()
  const { dirtyFields } = useFormState({ control: form.control })
  const isDirty = Object.keys(dirtyFields).some(
    (name) => !VIEW_FIELDS.includes(name),
  )
  const [discarding, setDiscarding] = useState(false)
  // One source replaces the other through the query alone.
  const leaving = useLeaveGuard(isDirty, { holdQuery: true })

  useEffect(() => {
    if (savedValues) form.reset(savedValues)
  }, [form, savedValues])
  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange])

  return (
    <>
      {dock && (isDirty || status === DataSourceStatus.PENDING) ? (
        <Dock target={dock}>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm font-medium text-fg">
              {t(
                isDirty
                  ? 'datasource.sync.unsaved'
                  : 'datasource.sync.notStartedSave',
              )}
            </p>
            <p className="text-xs text-fg-muted">
              {t(saveNote(status, linked))}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-space-sm">
            {isDirty ? (
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => setDiscarding(true)}
              >
                {t('datasource.sync.discard')}
              </Button>
            ) : null}
            <Button type="submit" form={formId} loading={saving}>
              {t('common.save')}
            </Button>
          </div>
        </Dock>
      ) : null}
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title={t('datasource.sync.discardTitle')}
        description={t('datasource.sync.discardDescription')}
        cancelLabel={t('datasource.sync.keepEditing')}
        confirmLabel={t('datasource.sync.discard')}
        variant="destructive"
        returnFocus={isDirty ? undefined : settingsHeading()}
        onConfirm={() => {
          // The bar and its button go first, so the dialog knows before it
          // closes that the focus has to return elsewhere.
          flushSync(() => {
            form.reset()
            onDiscard?.()
          })
          setDiscarding(false)
        }}
      />
      <ConfirmDialog
        open={leaving.held}
        onOpenChange={(open) => {
          if (!open) leaving.stay()
        }}
        title={t('datasource.sync.leaveTitle')}
        description={t('datasource.sync.discardDescription')}
        cancelLabel={t('datasource.sync.keepEditing')}
        confirmLabel={t('datasource.sync.leave')}
        variant="destructive"
        onConfirm={leaving.leave}
      />
    </>
  )
}

function Dock({
  target,
  children,
}: {
  target: HTMLElement
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const dock = ref.current
    // The first edit brings the bar up, perhaps over the field being edited.
    document.activeElement?.scrollIntoView?.({ block: 'nearest' })
    return () => {
      if (!dock) return
      // The pressed button goes away with the bar, and while saving it is
      // disabled, which has dropped the focus already.
      const focused = document.activeElement
      if (focused === document.body || dock.contains(focused))
        settingsHeading()?.focus({ preventScroll: true })
      playExit(dock)
    }
  }, [])
  return createPortal(
    <div
      ref={ref}
      data-slot="save-dock"
      className={cn(
        'ds-save-dock flex flex-wrap items-center gap-space-sm rounded-radius-xl border border-line bg-surface p-space-base shadow-elevation-high',
        dockMotionClass,
      )}
    >
      {children}
    </div>,
    target,
  )
}

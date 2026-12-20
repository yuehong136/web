import { useId, useEffect, useRef, useState } from 'react'
import { Label } from '@/components/ui/label'
import { useTranslation } from 'react-i18next'
import {
  Check,
  CopyPlus,
  Image as Photo,
  LoaderCircle,
  Plus,
  Trash2,
} from 'lucide-react'
import { MAX_EDITS, editMethod, type EditTask } from '@/api/image-edits'
import type { VersionInfo } from '@/api/image-artworks'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  ModalRoot,
  ModalContent,
  ModalDescription,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { useDocumentImage } from '@/hooks/use-document-image'
import {
  editable,
  editNs as k,
  remainingPoints,
} from '@/pages/images/edit-geometry'
import type { Session } from '@/pages/images/use-edit-session'
import { ns, WorkError } from '@/pages/images/work-feedback'

function Thumb({ file }: { file?: string | null }) {
  const image = useDocumentImage(
    file ? { kind: 'runtime', fileId: file } : null,
  )
  return (
    <span className="edit-thumb">
      {image.objectUrl ? (
        <img src={image.objectUrl} alt="" />
      ) : (
        <Photo className="size-icon-md" />
      )}
    </span>
  )
}
function VersionChooser({ d, close }: { d: Session; close: () => void }) {
  const { t } = useTranslation()
  const label = useId()
  const [copy, setCopy] = useState(false)
  const [versions, setVersions] = useState<VersionInfo[]>([])
  const { timeline, support } = d.s
  const limit = MAX_EDITS - d.tasks.length
  const busy = d.render.isPending
  const enough =
    remainingPoints(d.tasks) >=
    versions.length * d.active.marks.reduce((n, m) => n + m.points.length, 0)
  const canApply = !!(d.active.marks.length || d.active.prompt.trim())
  return (
    <ModalRoot
      open
      onOpenChange={(open, event) => {
        if (busy) event.cancel()
        else if (!open) close()
      }}
    >
      <ModalContent className="flex max-w-xl flex-col gap-space-md overflow-hidden p-space-md">
        <ModalTitle className="text-base font-semibold">
          {t(k + 'addVersions')}
        </ModalTitle>
        <ModalDescription className="edit-help">
          {t(k + 'versionHint', { count: limit })}
        </ModalDescription>
        <div className="edit-choices">
          {timeline.items
            .filter((v) => v.kind !== 'files' && (v.file_id || support.compose))
            .map((version) => {
              const on = versions.some((v) => v.id === version.id)
              return (
                <button
                  key={version.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={t(k + 'chooseVersion', {
                    version: 'V' + version.number,
                  })}
                  disabled={busy || (!on && versions.length >= limit)}
                  onClick={() =>
                    setVersions(
                      on
                        ? versions.filter((v) => v.id !== version.id)
                        : [...versions, version],
                    )
                  }
                >
                  <Thumb file={version.thumbnail_file_id ?? version.file_id} />
                  <span>{'V' + version.number}</span>
                  {on && <Check className="ml-auto size-icon-sm" />}
                </button>
              )
            })}
          {timeline.hasNextPage && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy || timeline.isFetching}
              onClick={() => void timeline.fetchNextPage()}
            >
              {t('common.more')}
            </Button>
          )}
        </div>
        {timeline.error && (
          <WorkError
            error={timeline.error}
            retry={() => void timeline.refetch()}
          />
        )}
        {canApply && (
          <Label htmlFor={label} className="edit-consent">
            <Checkbox
              id={label}
              aria-label={t(k + 'copy')}
              checked={copy}
              disabled={busy || !d.canCopy}
              onCheckedChange={setCopy}
            />
            {t(k + 'copy')}
          </Label>
        )}
        {copy && (
          <p className="edit-help">{t(k + (enough ? 'copyHint' : 'limit'))}</p>
        )}
        {d.render.error && <WorkError error={d.render.error} />}
        <div className="edit-row justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={close}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy || !versions.length || (copy && !enough)}
            onClick={async () => {
              if (await d.add(versions, copy)) close()
            }}
          >
            {busy ? (
              <>
                <LoaderCircle className="motion-safe:animate-spin" />
                {t(ns + 'rendering')}
              </>
            ) : (
              t(k + 'add', { count: versions.length })
            )}
          </Button>
        </div>
      </ModalContent>
    </ModalRoot>
  )
}
function Tile({ d, task, n }: { d: Session; task: EditTask; n: number }) {
  const { t } = useTranslation()
  const current = task.id === d.active.id
  const ref = useRef<HTMLDivElement>(null)
  const item = d.status(task)
  const candidate = item?.state === 'ready' && !item.stale
  const checkbox = candidate ? item.id : task.id
  const checked = candidate
    ? d.picked[checkbox] === true
    : d.selected.includes(task)
  const label = t(k + 'task', { n })
  const version = d.number(task.version_id)
  const status = item
    ? t(k + 'status.' + item.state)
    : t(k + 'method.' + editMethod(task))
  useEffect(() => {
    if (current)
      ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current])
  return (
    <div ref={ref} className="edit-tile" data-current={current}>
      {(candidate || editable(item)) && (
        <Checkbox
          aria-label={t(k + (candidate ? 'pickCandidate' : 'pickTask'), { n })}
          checked={checked}
          disabled={d.blocked}
          onCheckedChange={(v) =>
            d.choose((old) => ({ ...old, [checkbox]: v }))
          }
        />
      )}
      <button
        type="button"
        aria-pressed={current}
        disabled={d.blocked}
        onClick={() => d.select(task)}
        aria-label={label + ' · ' + status}
      >
        <Thumb file={item?.file_id ?? d.file(task.version_id)} />
        <span className="grid gap-space-2xs">
          <strong>
            {label}
            {version ? ' · V' + version : ''}
          </strong>
          <span className="edit-tag" data-state={item?.state}>
            {status}
            {!item && task.marks.length ? ' · ' + task.marks.length : ''}
          </span>
        </span>
      </button>
    </div>
  )
}
export function EditRail({ d }: { d: Session }) {
  const { t } = useTranslation()
  const [chooser, open] = useState(false)
  const [dropping, drop] = useState(false)
  const full = d.tasks.length >= MAX_EDITS
  const removable = editable(d.item) || d.item?.state === 'accepted'
  return (
    <section className="edit-rail" aria-label={t(k + 'batch')}>
      <div className="edit-roll">
        {d.tasks.map((task, i) => (
          <Tile key={task.id} d={d} task={task} n={i + 1} />
        ))}
      </div>
      <div className="edit-row edit-actions">
        <span className="text-xs text-fg-muted tabular-nums">
          {d.tasks.length}/{MAX_EDITS}
        </span>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          title={t(k + 'drop')}
          aria-label={t(k + 'drop')}
          disabled={d.blocked || d.tasks.length === 1 || !removable}
          onClick={() => drop(true)}
        >
          <Trash2 />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={t(k + 'duplicate')}
          title={t(k + 'duplicate')}
          disabled={d.blocked || full || !d.canCopy}
          onClick={d.duplicate}
        >
          <CopyPlus />
          <span>{t(k + 'duplicate')}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={t(k + 'addVersions')}
          title={t(k + 'addVersions')}
          disabled={d.blocked || full}
          onClick={() => {
            d.render.reset()
            open(true)
          }}
        >
          <Plus />
          <span>{t(k + 'addVersions')}</span>
        </Button>
      </div>
      {chooser && <VersionChooser d={d} close={() => open(false)} />}
      <ConfirmDialog
        open={dropping}
        onOpenChange={drop}
        title={t(k + 'drop')}
        description={t(k + 'dropHint')}
        variant="destructive"
        confirmLabel={t(k + 'drop')}
        onConfirm={() => {
          d.drop()
          drop(false)
        }}
      />
    </section>
  )
}

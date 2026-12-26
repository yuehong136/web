import { useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUp, Folder } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useKnowledgeFiles } from '@/hooks/use-knowledge-files'
import type { LibraryFile } from '@/api/knowledge-files'
import { Feedback, Pager } from '../../compilation/common'

export function LibraryDialog({
  dataset,
  close,
  trigger,
}: {
  dataset: { id: string; name: string }
  close: () => void
  trigger: RefObject<HTMLButtonElement | null>
}) {
  const { t } = useTranslation()
  const [path, visit] = useState<LibraryFile[]>([])
  const [page, turn] = useState(1)
  const [selected, select] = useState<LibraryFile[]>([])
  const [moving, move] = useState<LibraryFile>()
  const [queued, queue] = useState<string[]>([])
  const current = path.at(-1)
  const { listing, action, refresh } = useKnowledgeFiles(
    dataset.id,
    current?.id,
    page,
  )
  const data = listing.data
  const busy = action.isPending
  const destination =
    moving && data && !listing.isError && data.folder !== moving.parent_id
  const linked = (item: LibraryFile) =>
    item.kbs_info.some((kb) => kb.kb_id === dataset.id)
  const managed = (item: LibraryFile) =>
    item.source_type === 'knowledgebase' ||
    item.name.toLowerCase() === '.knowledgebase'
  const title = (item: LibraryFile) =>
    item.name.toLowerCase() === '.knowledgebase'
      ? t('knowledge.library.datasets')
      : item.name
  const entries =
    data?.entries.filter(
      (item) => !moving || (item.type === 'folder' && !managed(item)),
    ) ?? []
  const go = (next: LibraryFile[]) => {
    visit(next)
    turn(1)
    action.reset()
  }
  const submit = () => {
    if (!data || listing.isError || busy) return
    if (moving) {
      action.mutate(
        { id: moving.id, destination: data.folder },
        { onSuccess: () => move(undefined) },
      )
    } else {
      const ids = selected.map((item) => item.id)
      action.mutate(
        { ids },
        {
          onSuccess: () => {
            queue((old) => [...old, ...ids])
            select([])
          },
        },
      )
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent modal returnFocusRef={trigger} showCloseButton={!busy}>
        <DialogHeader className="pr-space-2xl">
          <DialogTitle>
            {t(moving ? 'knowledge.library.choose' : 'knowledge.library.title')}
          </DialogTitle>
          <DialogDescription className="break-words">
            {moving
              ? t('knowledge.library.confirm', { name: moving.name })
              : t('knowledge.library.hint', { name: dataset.name })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-space-sm">
          <div className="flex items-center gap-space-xs">
            {current && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('knowledge.library.up')}
                disabled={busy}
                onClick={() => go(path.slice(0, -1))}
              >
                <ArrowUp aria-hidden />
              </Button>
            )}
            <strong
              aria-current={destination ? 'location' : undefined}
              className="min-w-0 flex-1 rounded-radius-sm px-space-sm py-space-xs break-words aria-[current=location]:bg-sunken"
            >
              {current ? title(current) : t('knowledge.library.root')}
            </strong>
            <Button
              disabled={busy || listing.isFetching}
              variant="ghost"
              size="sm"
              onClick={() => void refresh()}
            >
              {t('knowledge.common.refresh')}
            </Button>
          </div>
          {listing.isPending ? (
            <output>{t('knowledge.common.loading')}</output>
          ) : listing.isError ? (
            <Feedback error={listing.error} retry={() => void refresh()} />
          ) : (
            <>
              {!entries.length && (
                <p className="text-sm text-fg-muted">
                  {t(
                    moving
                      ? 'knowledge.library.noFolders'
                      : 'knowledge.library.empty',
                  )}
                </p>
              )}
              {entries.map((item) => {
                if (item.type === 'folder')
                  return (
                    <button
                      type="button"
                      key={item.id}
                      disabled={busy}
                      onClick={() => go([...path, item])}
                      className="flex w-full items-center gap-space-sm rounded-radius-sm py-space-xs text-left focus-ring hover:bg-fill-hover"
                    >
                      <Folder className="size-icon-sm shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">{title(item)}</span>
                    </button>
                  )
                const pending = queued.includes(item.id)
                const checked = selected.some((file) => file.id === item.id)
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-space-sm py-space-xs"
                  >
                    <Label
                      htmlFor={'library-' + item.id}
                      className="flex min-w-0 flex-1 items-center gap-space-sm"
                    >
                      <Checkbox
                        id={'library-' + item.id}
                        aria-label={item.name}
                        disabled={busy || pending || linked(item)}
                        checked={checked}
                        onCheckedChange={() =>
                          select(
                            checked
                              ? selected.filter((file) => file.id !== item.id)
                              : [...selected, item],
                          )
                        }
                      />
                      <span className="min-w-0 break-words">{item.name}</span>
                    </Label>
                    {linked(item) || pending ? (
                      <span className="text-xs text-fg-muted">
                        {t(
                          linked(item)
                            ? 'knowledge.library.linked'
                            : 'knowledge.library.pending',
                        )}
                      </span>
                    ) : (
                      !item.kbs_info.length &&
                      !managed(item) &&
                      !path.some(managed) &&
                      !selected.length && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t('knowledge.library.moveFile', {
                            name: item.name,
                          })}
                          disabled={busy}
                          onClick={() => {
                            move(item)
                            go([])
                          }}
                        >
                          {t('knowledge.library.move')}
                        </Button>
                      )
                    )}
                  </div>
                )
              })}
              <Pager
                page={page}
                total={data?.total ?? 0}
                change={(value) => {
                  if (!busy) turn(value)
                }}
              />
            </>
          )}
          {selected.length > 0 && (
            <ul className="flex flex-wrap gap-space-xs">
              {selected.map((item) => (
                <li key={item.id} className="max-w-full">
                  <Button
                    variant="outline"
                    size="sm"
                    className="max-w-full"
                    disabled={busy}
                    aria-label={t('knowledge.library.unselect', {
                      name: item.name,
                    })}
                    onClick={() =>
                      select(selected.filter((file) => file.id !== item.id))
                    }
                  >
                    <span className="truncate">{item.name}</span> ×
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Feedback error={action.error} />
          {action.isSuccess && (
            <output className="block text-sm">
              {t(
                'ids' in action.variables
                  ? 'knowledge.library.queued'
                  : 'knowledge.library.moved',
              )}
            </output>
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              if (moving) {
                move(undefined)
                go([])
              } else close()
            }}
          >
            {t(moving ? 'knowledge.common.cancel' : 'common.close')}
          </Button>
          <Button
            loading={busy}
            disabled={
              !data ||
              listing.isError ||
              listing.isFetching ||
              busy ||
              (moving ? !destination : !selected.length)
            }
            onClick={submit}
          >
            {moving
              ? t('knowledge.library.here')
              : t('knowledge.library.add', { count: selected.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

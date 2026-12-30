import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Link2, Minus, Plus, Search } from 'lucide-react'
import type { LibraryFile } from '@/api/knowledge-files'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  useLinkTargets,
  type useKnowledgeFiles,
} from '@/hooks/use-knowledge-files'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import type { KnowledgeBase } from '@/types/api'
import { Feedback, Pager } from '../../compilation/common'

function TargetName({ item }: { item: KnowledgeBase }) {
  return (
    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
      {item.name}
      {item.nickname && (
        <span className="ml-space-xs text-xs text-fg-muted">
          {item.nickname}
        </span>
      )}
    </span>
  )
}

type Props = Pick<ReturnType<typeof useKnowledgeFiles>, 'edit' | 'read'> & {
  owner: string
  source: LibraryFile
  done: (saved: boolean) => void
}

export function LibraryLinks({ owner, source, read, edit, done }: Props) {
  const { t } = useTranslation()
  const [file, setFile] = useState(source)
  const [page, turn] = useState(1)
  const [search, type] = useState('')
  const keywords = useDebouncedValue(search.trim(), 200)
  const [review, setReview] = useState(false)
  const [added, add] = useState<KnowledgeBase[]>([])
  const [removed, remove] = useState<string[]>([])
  const [checking, check] = useState(false)
  const [readFailure, fail] = useState(false)
  const { linked, choices } = useLinkTargets(
    owner,
    file,
    keywords,
    page,
    !review,
  )
  const submitting = useRef(false)
  const busy = checking || edit.isPending
  const existing = linked.isError ? [] : (linked.data ?? [])
  const deleting = existing.filter((item) => removed.includes(item.id))
  const dirty = !!(added.length || deleting.length)
  const ready =
    linked.isSuccess && !linked.isFetching && deleting.length === removed.length
  const stale = keywords !== search.trim()
  const focus = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (review) heading.current?.focus()
    else focus.current?.focus()
  }, [review])
  const selected = existing.filter(
    (item) => !review || removed.includes(item.id),
  )
  const additions = added.filter(
    (item) => !existing.some((link) => link.id === item.id),
  )

  const reconcile = async () => {
    check(true)
    fail(false)
    try {
      const latest = await read(file)
      const present = new Set(latest.kbs_info.map((link) => link.kb_id))
      setFile(latest)
      add(added.filter((item) => !present.has(item.id)))
      // A newly-created association to the same database needs a new choice.
      remove(
        removed.filter(
          (id) =>
            present.has(id) &&
            latest.kbs_info
              .filter((link) => link.kb_id === id)
              .every((link) =>
                file.kbs_info.some(
                  (old) =>
                    old.document_id === link.document_id && old.kb_id === id,
                ),
              ),
        ),
      )
      edit.reset()
      setReview(false)
    } catch {
      fail(true)
    } finally {
      check(false)
    }
  }
  const submit = () => {
    if (submitting.current || busy || !ready || !dirty || edit.isError) return
    if (!review) return setReview(true)
    submitting.current = true
    edit.mutate(
      { file, add: additions, remove: deleting },
      {
        onSuccess: () => done(true),
        onSettled: () => {
          submitting.current = false
        },
      },
    )
  }
  const caption = (kind: 'keep' | 'remove' | 'add') => {
    const Icon = kind === 'remove' ? Minus : kind === 'add' ? Plus : Check
    return (
      <span
        className={
          kind === 'remove'
            ? 'flex items-center text-xs text-danger-fg'
            : kind === 'add'
              ? 'flex items-center text-xs text-success-fg'
              : 'flex items-center text-xs text-fg-muted'
        }
      >
        <Icon className="size-icon-xs" aria-hidden />
        {kind === 'remove'
          ? t('knowledge.library.removing')
          : kind === 'add'
            ? t('knowledge.library.adding')
            : t('knowledge.library.kept')}
      </span>
    )
  }
  return (
    <>
      <DialogHeader className="pr-space-2xl">
        <DialogTitle>
          <span tabIndex={-1} ref={heading}>
            {t(
              review ? 'knowledge.library.review' : 'knowledge.library.manage',
            )}
          </span>
        </DialogTitle>
        <DialogDescription className="flex items-center gap-space-xs [overflow-wrap:anywhere]">
          <Link2 className="size-icon-sm shrink-0" aria-hidden />
          {file.name}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-space-md">
        {edit.isError ? (
          <div role="alert" className="space-y-space-sm text-sm">
            <p>
              {t(
                readFailure
                  ? 'knowledge.library.unavailable'
                  : 'knowledge.library.checkAgain',
              )}
            </p>
            <Button
              size="sm"
              variant="outline"
              loading={checking}
              disabled={busy}
              onClick={() => void reconcile()}
            >
              {t('knowledge.library.reload')}
            </Button>
          </div>
        ) : linked.isError ? (
          <Feedback error={linked.error} retry={() => void linked.refetch()} />
        ) : !ready ? (
          <output>{t('knowledge.common.loading')}</output>
        ) : (
          <>
            {review && deleting.length > 0 && (
              <p className="rounded-radius-md bg-danger-soft p-space-sm text-sm text-danger-fg">
                {t('knowledge.library.impact', { count: deleting.length })}
              </p>
            )}
            {(selected.length > 0 || additions.length > 0) && (
              <section aria-label={t('knowledge.library.selection')}>
                {!review && (
                  <h3 className="mb-space-xs text-xs font-medium text-fg-muted">
                    {t('knowledge.library.selection')}
                  </h3>
                )}
                <ul
                  className={
                    review
                      ? 'divide-y divide-line'
                      : 'max-h-40 divide-y divide-line overflow-y-auto pr-space-xs'
                  }
                >
                  {[...additions, ...selected].map((item) => {
                    const isNew = additions.includes(item)
                    const undo = removed.includes(item.id)
                    return (
                      <li
                        key={item.id}
                        className="flex min-w-0 items-center gap-space-sm py-space-sm text-sm"
                      >
                        {!review && (
                          <Checkbox
                            aria-label={t('knowledge.library.linkTarget', {
                              name: item.name,
                            })}
                            checked={!undo}
                            onCheckedChange={() => {
                              if (isNew)
                                add(
                                  added.filter((entry) => entry.id !== item.id),
                                )
                              else
                                remove(
                                  undo
                                    ? removed.filter((id) => id !== item.id)
                                    : [...removed, item.id],
                                )
                            }}
                          />
                        )}
                        <TargetName item={item} />
                        {caption(isNew ? 'add' : undo ? 'remove' : 'keep')}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </>
        )}
        {!review && !edit.isError && (
          <section>
            <div className="relative mb-space-xs">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-space-sm z-10 size-icon-sm -translate-y-1/2 text-fg-muted"
              />
              <Input
                ref={focus}
                type="search"
                value={search}
                onChange={(event) => {
                  type(event.target.value)
                  turn(1)
                }}
                className="pl-space-2xl"
                placeholder={t('knowledge.library.search')}
                aria-label={t('knowledge.library.search')}
              />
            </div>
            {choices.isError ? (
              <Feedback
                error={choices.error}
                retry={() => void choices.refetch()}
              />
            ) : stale || choices.isFetching || !choices.data ? (
              <output>{t('knowledge.common.loading')}</output>
            ) : (
              <>
                {!choices.data.kbs.length && (
                  <p className="py-space-sm text-sm text-fg-muted">
                    {t('knowledge.library.noMatches')}
                  </p>
                )}
                {choices.data.kbs.map((item) => {
                  const current = existing.some((entry) => entry.id === item.id)
                  const picked = added.some((entry) => entry.id === item.id)
                  const checked = current ? !removed.includes(item.id) : picked
                  return (
                    <Label
                      key={item.id}
                      className="flex min-w-0 cursor-pointer items-center gap-space-sm rounded-radius-sm px-space-xs py-space-sm hover:bg-fill-hover"
                    >
                      <Checkbox
                        checked={checked}
                        disabled={!ready || busy}
                        aria-label={item.name}
                        onCheckedChange={() => {
                          if (current)
                            remove(
                              checked
                                ? [...removed, item.id]
                                : removed.filter((id) => id !== item.id),
                            )
                          else
                            add(
                              picked
                                ? added.filter((entry) => entry.id !== item.id)
                                : [...added, item],
                            )
                        }}
                      />
                      <TargetName item={item} />
                      {current && caption(checked ? 'keep' : 'remove')}
                    </Label>
                  )
                })}
                <Pager page={page} total={choices.data.total} change={turn} />
              </>
            )}
          </section>
        )}
      </DialogBody>
      <DialogFooter>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            review && !edit.isError ? setReview(false) : done(false)
          }
        >
          {t('knowledge.library.back')}
        </Button>
        {!edit.isError && (
          <Button
            disabled={busy || !ready || !dirty}
            loading={edit.isPending}
            variant={review && deleting.length ? 'destructive' : 'default'}
            onClick={submit}
          >
            {review
              ? t('knowledge.library.apply')
              : t('knowledge.library.reviewCount', {
                  count: additions.length + deleting.length,
                })}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

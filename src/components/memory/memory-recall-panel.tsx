import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Search } from 'lucide-react'
import { memoryAPI } from '@/api/memory'
import { memoryKeys } from '@/hooks/use-memory'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns/page-states'
import { MemoryTypeBadge } from './memory-labels'
import { MemoryTime } from './memory-time'
import type { MemoryMessage } from '@/types/memory'

export function MemoryRecallPanel({
  memoryId,
  open,
  ask,
  onOpenChange,
  onInspect,
}: {
  memoryId: string
  open: boolean
  /** A question asked elsewhere: a new object is asked as soon as it arrives. */
  ask?: { query: string }
  onOpenChange: (open: boolean) => void
  onInspect: (message: MemoryMessage) => void
}) {
  const { t } = useTranslation()
  const [question, setQuestion] = useState('')
  const [threshold, setThreshold] = useState(0.2)
  const [submitted, setSubmitted] = useState<{
    query: string
    similarity_threshold: number
  } | null>(null)
  const [asked, setAsked] = useState<typeof ask>()
  if (ask !== asked) {
    setAsked(ask)
    if (ask) {
      setQuestion(ask.query)
      setSubmitted({ query: ask.query, similarity_threshold: threshold })
    }
  }
  const result = useQuery({
    queryKey: [...memoryKeys.messages(memoryId), 'recall', submitted],
    queryFn: ({ signal }) =>
      memoryAPI.message.search(
        {
          memory_id: [memoryId],
          query: submitted!.query,
          similarity_threshold: submitted!.similarity_threshold,
          top_n: 5,
        },
        signal,
      ),
    enabled: open && !!submitted,
    retry: false,
    refetchOnWindowFocus: false,
  })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="memory-view flex w-full flex-col gap-0 p-0 sm:max-w-xl"
        closeLabel={t('common.close')}
      >
        <SheetHeader className="pr-space-3xl border-b border-line-subtle p-space-lg">
          <SheetTitle>{t('memory.workspace.testRecall')}</SheetTitle>
          <SheetDescription>
            {t('memory.workspace.recallDescription')}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-auto p-space-lg">
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (question.trim()) {
                const next = {
                  query: question.trim(),
                  similarity_threshold: threshold,
                }
                if (
                  submitted?.query === next.query &&
                  submitted.similarity_threshold === threshold
                )
                  void result.refetch()
                else setSubmitted(next)
              }
            }}
            className="space-y-space-base"
          >
            <Label htmlFor="memory-recall-query">
              {t('memory.workspace.recallQuestion')}
            </Label>
            <div className="flex gap-space-sm">
              <Input
                id="memory-recall-query"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t('memory.workspace.recallPlaceholder')}
                autoComplete="off"
              />
              <Button
                type="submit"
                disabled={!question.trim() || result.isFetching}
              >
                <Search className="size-icon-sm" />
                {t('memory.workspace.recall')}
              </Button>
            </div>
            <details className="text-xs text-fg-muted">
              <summary className="cursor-pointer">
                {t('memory.workspace.recallOptions')}
              </summary>
              <div className="mt-space-base flex items-center justify-between gap-space-base">
                <Label htmlFor="recall-threshold">
                  {t('memory.workspace.threshold')}
                </Label>
                <Input
                  id="recall-threshold"
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  className="w-24"
                  value={threshold}
                  onChange={(e) =>
                    setThreshold(
                      Math.min(1, Math.max(0, Number(e.target.value))),
                    )
                  }
                />
              </div>
            </details>
          </form>
          <div
            className="mt-space-xl"
            aria-live="polite"
            aria-busy={result.isFetching}
          >
            {!submitted ? (
              <PageEmptyState
                title={t('memory.workspace.recallReady')}
                description={t('memory.workspace.recallBoundary')}
                icon={<Search className="size-icon-lg" />}
              />
            ) : result.isFetching ? (
              <PageLoadingState />
            ) : result.isError ? (
              <PageErrorState
                description={t('memory.workspace.recallError')}
                onRetry={() => result.refetch()}
              />
            ) : (
              <>
                <p className="mb-space-base text-xs text-fg-muted">
                  {t('memory.workspace.recallResults', {
                    count: result.data?.length ?? 0,
                    query: submitted.query,
                  })}
                </p>
                {!result.data?.length ? (
                  <PageEmptyState
                    title={t('memory.workspace.noRecall')}
                    description={t('memory.workspace.noRecallDescription')}
                  />
                ) : (
                  <div className="space-y-space-base">
                    {result.data.map((message, index) => (
                      <button
                        type="button"
                        key={`${message.memory_id}-${message.message_id}`}
                        onClick={() => {
                          onOpenChange(false)
                          onInspect(message)
                        }}
                        className="block w-full space-y-space-sm rounded-radius-xl border border-line-subtle bg-surface p-space-base text-left hover:border-line focus-visible:ring-2 focus-visible:ring-line-focus"
                      >
                        <span className="line-clamp-5 block text-sm leading-relaxed break-words whitespace-pre-wrap">
                          {message.content}
                        </span>
                        <span className="flex items-center gap-space-sm text-xs text-fg-subtle">
                          <span className="tabular-nums">{index + 1}</span>
                          <MemoryTypeBadge type={message.message_type} />
                          <MemoryTime
                            value={message.valid_at}
                            className="flex-1 tabular-nums"
                          />
                          <ArrowUpRight
                            aria-hidden="true"
                            className="size-icon-sm"
                          />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <p className="mt-space-lg text-xs leading-relaxed text-fg-subtle">
                  {t('memory.workspace.recallBoundary')}
                </p>
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

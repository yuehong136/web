import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { RefreshCw, Trash2 } from 'lucide-react'
import { APIError } from '@/api/client'
import { compilationAPI } from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Feedback } from '../common'
import { SearchField, useTopicSearch } from './topic-nav'
import { NavigationEntries } from '../document-outline'

interface Confirmation {
  revision: string
  target: { node: string } | { all: true }
  label: string
  count: number
}

export function NavigationView({ id }: { id: string }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const search = useTopicSearch()
  const term = search.question
  const query = useQuery({
    queryKey: compilationKeys.result(id, 'navigation', 'root', term),
    queryFn: ({ signal }) => compilationAPI.navigation(id, term, signal),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
  })
  const [heading, setHeading] = useState<HTMLHeadingElement | null>(null)
  const [confirmation, ask] = useState<Confirmation | null>(null)
  const removal = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: ({ revision, target }: Confirmation) =>
      compilationAPI.deleteNavigation(id, revision, target),
    onMutate: () =>
      client.cancelQueries({
        queryKey: compilationKeys.result(id, 'navigation', 'children'),
      }),
    onSuccess: () => ask(null),
    // A failed cleanup can follow an already committed pointer swap.
    onSettled: () =>
      // Re-read the root first. Its revision keys the child queries, and
      // the branch being removed might no longer exist after the write.
      client.invalidateQueries({
        queryKey: compilationKeys.result(id, 'navigation', 'root'),
      }),
  })
  const prompt = (choice: Confirmation) => {
    removal.reset()
    ask(choice)
  }
  const data = query.data
  const revision =
    data?.can_delete === true &&
    data.revision &&
    /^[0-9a-f]{64}$/.test(data.revision)
      ? data.revision
      : null
  const count = data?.doc_count ?? 0
  const conflict =
    removal.error instanceof APIError &&
    [404, 409].includes(removal.error.status)
  const clear = confirmation && 'all' in confirmation.target
  return (
    <section className="scroll-area min-h-0 flex-1 overflow-y-auto p-space-base">
      <div className="mx-auto max-w-3xl space-y-space-base">
        <div className="flex flex-wrap items-center gap-space-sm">
          <h2
            ref={setHeading}
            tabIndex={-1}
            className="me-auto font-medium focus-ring"
          >
            {data?.doc_count === undefined
              ? t('knowledge.compilation.navigationTab')
              : t('knowledge.compilation.navigationTitle', { n: count })}
          </h2>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t('knowledge.common.refresh')}
            disabled={query.isFetching || removal.isPending}
            onClick={() => void query.refetch()}
          >
            <RefreshCw aria-hidden />
          </Button>
          {revision && count > 0 && !query.isError && (
            <Button
              size="sm"
              variant="outline"
              disabled={query.isFetching || removal.isPending}
              onClick={() =>
                prompt({ revision, target: { all: true }, label: '', count })
              }
            >
              <Trash2 aria-hidden />
              {t('knowledge.compilation.navigationClear')}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-space-xs">
          <div className="min-w-0 flex-1">
            <SearchField
              search={search}
              label={t('knowledge.compilation.navigationSearch')}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={
              !search.text.trim() ||
              (query.isFetching && term === search.text.trim())
            }
            onClick={() => search.ask()}
          >
            {t('knowledge.compilation.methodSearch')}
          </Button>
        </div>
        {query.isError ? (
          <Feedback error={query.error} retry={() => void query.refetch()} />
        ) : query.isPending ? (
          <output>{t('knowledge.common.loading')}</output>
        ) : !query.data.items.length ? (
          <p className="text-fg-muted">
            {term
              ? t('knowledge.compilation.navigationNoMatch')
              : t('knowledge.compilation.navigationEmpty')}
          </p>
        ) : (
          <NavigationEntries
            id={id}
            key={term}
            keywords={term}
            data={query.data}
            remove={
              revision && !removal.isPending && !query.isFetching
                ? (node, label, n) =>
                    prompt({ revision, target: { node }, label, count: n })
                : undefined
            }
          />
        )}
      </div>
      <ConfirmDialog
        open={!!confirmation}
        onOpenChange={(open) => {
          if (!open) ask(null)
        }}
        title={
          clear
            ? t('knowledge.compilation.navigationClear')
            : t('knowledge.compilation.navigationRemoveTitle')
        }
        description={
          clear
            ? t('knowledge.compilation.navigationClearNote', {
                count: confirmation.count,
              })
            : t('knowledge.compilation.navigationRemoveNote', {
                count: confirmation?.count ?? 0,
              })
        }
        pending={removal.isPending}
        variant="destructive"
        returnFocus={removal.isPending || removal.isSuccess ? heading : null}
        confirmDisabled={
          conflict ||
          !revision ||
          query.isError ||
          (!removal.error && confirmation?.revision !== revision)
        }
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (confirmation) removal.mutate(confirmation)
        }}
      >
        {confirmation?.label && (
          <p className="max-h-36 overflow-y-auto wrap-anywhere whitespace-pre-wrap">
            {confirmation.label}
          </p>
        )}
        {conflict ||
        (confirmation &&
          !removal.error &&
          confirmation.revision !== revision) ? (
          <p role="alert" className="text-danger-fg">
            {t('knowledge.compilation.navigationConflict')}
          </p>
        ) : (
          <Feedback error={removal.error} />
        )}
      </ConfirmDialog>
    </section>
  )
}

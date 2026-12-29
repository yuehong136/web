import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import { Command } from '@/components/ui/command'
import { Spinner } from '@/components/ui/spinner'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useKnowledgeBasesById } from '@/hooks/use-knowledge-by-id'
import { TaskStatus } from '@/hooks/use-document-request'
import {
  rememberScopedDocument,
  useDocumentSearch,
} from '@/hooks/use-scoped-documents'
import {
  MAX_SCOPED_DOCUMENTS,
  type DocumentScope,
} from '@/lib/chat/document-scope'
import type { Document } from '@/types/api'
import './document-scope.css'

const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase()

/** A run that failed can leave chunks behind, and those are searched. */
const hasChunks = ({ chunk_num }: Document) => chunk_num > 0

/** Why a document cannot be chosen, or finds less than it holds. */
const stateOf = (document: Document) => {
  if (document.status === '0') return 'off'
  if (document.run === TaskStatus.RUNNING) return 'parsing'
  if (!hasChunks(document)) return 'blank'
  return document.run === TaskStatus.FAIL || document.run === TaskStatus.CANCEL
    ? 'partial'
    : undefined
}

/** The app's documents by name; choosing one adds or drops it. */
export function DocumentScopeList({
  scope: { datasetIds, docIds, setDocIds },
  focusSearch,
  onChosen,
  onClose,
}: {
  scope: DocumentScope
  /** Takes what is typed next, also when this arrives after the popup. */
  focusSearch: boolean
  onChosen: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [startsInSearch] = useState(focusSearch)
  useEffect(() => {
    if (startsInSearch) input.current?.focus()
  }, [startsInSearch])
  const [search, setSearch] = useState('')
  const typed = search.trim()
  const keywords = useDebouncedValue(typed, 250)
  const { data, isError, isPlaceholderData, isFetching, refetch } =
    useDocumentSearch(datasetIds, keywords)
  const { knowledgeBases } = useKnowledgeBasesById(datasetIds)
  // Until the answer to these words is here, Enter must not pick a row that
  // does not have them.
  const isWaiting = typed !== keywords || isPlaceholderData
  const isFull = docIds.length >= MAX_SCOPED_DOCUMENTS
  const groups = (data?.groups ?? []).map(({ datasetId, documents }) => ({
    id: datasetId,
    heading:
      datasetIds.length > 1
        ? knowledgeBases.find(({ id }) => id === datasetId)?.name
        : undefined,
    items: documents
      .filter(
        ({ name }) => !isWaiting || normalize(name).includes(normalize(typed)),
      )
      // What can be chosen comes first.
      .sort((a, b) => Number(hasChunks(b)) - Number(hasChunks(a)))
      .map((document) => {
        const state = stateOf(document)
        const isChosen = docIds.includes(document.id)
        return {
          value: document.id,
          name: document.name,
          state,
          isChosen,
          disabled:
            !isChosen && (state === 'off' || !hasChunks(document) || isFull),
        }
      }),
  }))
  const more = isWaiting
    ? 0
    : (data?.groups ?? []).reduce(
        (sum, { total, documents }) =>
          sum + Math.max(0, total - documents.length),
        0,
      )
  const note = isFull
    ? t('chat.scope.limit', { count: MAX_SCOPED_DOCUMENTS })
    : data?.unread
      ? t('chat.scope.unread', { count: data.unread })
      : more > 0
        ? t('chat.scope.more', { count: more })
        : undefined
  return (
    <Command
      className="h-full"
      listClassName="max-h-none flex-1"
      input={{ ref: input, placeholder: t('chat.scope.search') }}
      searchValue={search}
      onSearchChange={setSearch}
      groups={isError ? [] : groups}
      multiple
      isSelected={({ isChosen }) => isChosen}
      onSelect={({ value, name, isChosen }) => {
        rememberScopedDocument(client, { id: value, name })
        setDocIds(
          isChosen ? docIds.filter((id) => id !== value) : [...docIds, value],
        )
        onChosen()
      }}
      actions={isWaiting || isFetching ? <Spinner size="sm" /> : null}
      empty={
        isError ? (
          <Button type="button" variant="ghost" onClick={() => void refetch()}>
            {t('chat.scope.retry')}
          </Button>
        ) : isWaiting || !data ? (
          t('common.loading')
        ) : typed ? (
          t('chat.scope.noMatch')
        ) : (
          t('chat.scope.empty')
        )
      }
      footer={
        <div className="mt-auto flex shrink-0 items-center justify-between gap-space-sm border-t border-line-subtle p-space-xs ps-space-sm">
          <output className="min-w-0 text-xs text-fg-muted">{note}</output>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="document-scope-done shrink-0"
            onClick={onClose}
          >
            {t('chat.scope.done')}
          </Button>
        </div>
      }
    >
      {({ name, state, isChosen }) => (
        <span className="flex min-w-0 flex-1 items-center gap-space-sm pointer-coarse:min-h-9">
          <FileKindTile name={name} size="sm" />
          <span className="min-w-0 flex-1 truncate" title={name}>
            {name}
          </span>
          {state && (
            <span className="shrink-0 text-xs text-fg-muted">
              {t(`chat.scope.${state}`)}
            </span>
          )}
          {isChosen && (
            <Check aria-hidden="true" className="size-icon-sm text-accent-fg" />
          )}
        </span>
      )}
    </Command>
  )
}

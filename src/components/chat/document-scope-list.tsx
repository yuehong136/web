import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import { Command, type CommandGroup } from '@/components/ui/command'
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

/** Something else an @ can name, such as an app. */
export interface MentionTarget {
  value: string
  name: string
  /** What a search looks in. */
  keywords: string
  icon: ReactNode
  isChosen: boolean
  choose: () => void
}

export interface MentionGroup {
  id: string
  heading: string
  items: MentionTarget[]
  /** Why nothing is listed. */
  problem?: string
}

/** Rows of each group before anything is typed, so that the next is in view. */
const PREVIEW = 3

interface Entry {
  value: string
  name: string
  icon: ReactNode
  detail?: string
  isChosen: boolean
  disabled?: boolean
  choose?: () => void
}

export interface DocumentScopeListProps {
  scope: DocumentScope
  /** Takes what is typed next, also when this arrives after the popup. */
  focusSearch: boolean
  onChosen: () => void
  onClose: () => void
  /** Listed after the documents, which then make up one group. */
  mentions?: { search: string; groups: MentionGroup[] }
}

/** The app's documents by name; choosing one adds or drops it. */
export function DocumentScopeList({
  scope: { datasetIds, docIds, setDocIds },
  focusSearch,
  onChosen,
  onClose,
  mentions,
}: DocumentScopeListProps) {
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
  const found = isError ? [] : (data?.groups ?? [])
  const datasetName = (datasetId: string) =>
    datasetIds.length > 1
      ? knowledgeBases.find(({ id }) => id === datasetId)?.name
      : undefined
  const list = (
    documents: Document[],
    detail?: (document: Document) => string | undefined,
  ) =>
    documents
      .filter(
        ({ name }) => !isWaiting || normalize(name).includes(normalize(typed)),
      )
      // What can be chosen comes first.
      .sort((a, b) => Number(hasChunks(b)) - Number(hasChunks(a)))
      .map((document): Entry => {
        const { id, name } = document
        const state = stateOf(document)
        const isChosen = docIds.includes(id)
        return {
          value: id,
          name,
          icon: <FileKindTile name={name} size="sm" />,
          detail: state ? t(`chat.scope.${state}`) : detail?.(document),
          isChosen,
          disabled:
            !isChosen && (state === 'off' || !hasChunks(document) || isFull),
          choose: () => {
            rememberScopedDocument(client, { id, name })
            setDocIds(
              isChosen
                ? docIds.filter((other) => other !== id)
                : [...docIds, id],
            )
          },
        }
      })
  const words = normalize(typed).split(/\s+/)
  const groups: CommandGroup<Entry>[] = mentions
    ? [
        {
          id: 'documents',
          heading: t('chat.scope.group'),
          items: list(
            found
              .flatMap(({ documents }) => documents)
              .sort((a, b) => (b.create_time ?? 0) - (a.create_time ?? 0)),
            ({ kb_id }) => datasetName(kb_id),
          ),
        },
        ...mentions.groups.map(({ id, heading, items, problem }) => ({
          id,
          heading,
          items: problem
            ? [
                {
                  value: `${id}:problem`,
                  name: problem,
                  icon: null,
                  isChosen: false,
                  disabled: true,
                },
              ]
            : items.filter(({ keywords }) =>
                words.every((word) => normalize(keywords).includes(word)),
              ),
        })),
      ]
    : found.map(({ datasetId, documents }) => ({
        id: datasetId,
        heading: datasetName(datasetId),
        items: list(documents),
      }))
  const isPreview = Boolean(mentions) && !typed
  const more = isWaiting
    ? 0
    : found.reduce(
        (sum, { total, documents }) =>
          sum + Math.max(0, total - documents.length),
        0,
      )
  const note = isFull
    ? t('chat.scope.limit', { count: MAX_SCOPED_DOCUMENTS })
    : data?.unread
      ? t('chat.scope.unread', { count: data.unread })
      : isPreview &&
          (more > 0 || groups.some(({ items }) => items.length > PREVIEW))
        ? t('chat.scope.preview', { count: PREVIEW })
        : more > 0
          ? t('chat.scope.more', { count: more })
          : undefined
  const retry = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => void refetch()}
    >
      {t('chat.scope.retry')}
    </Button>
  )
  return (
    <Command
      className="h-full"
      listClassName="max-h-none flex-1"
      input={{
        ref: input,
        placeholder: mentions?.search ?? t('chat.scope.search'),
      }}
      searchValue={search}
      onSearchChange={setSearch}
      groups={
        isPreview
          ? groups.map((group) => ({
              ...group,
              items: group.items.slice(0, PREVIEW),
            }))
          : groups
      }
      multiple
      isSelected={({ isChosen }) => isChosen}
      onSelect={({ choose }) => {
        choose?.()
        onChosen()
      }}
      actions={isWaiting || isFetching ? <Spinner size="sm" /> : null}
      empty={
        isError
          ? retry
          : isWaiting || !data
            ? t('common.loading')
            : typed
              ? t(mentions ? 'chat.scope.noMention' : 'chat.scope.noMatch')
              : t('chat.scope.empty')
      }
      footer={
        <div className="mt-auto flex shrink-0 items-center justify-between gap-space-sm border-t border-line-subtle p-space-xs ps-space-sm">
          {/* With other groups listed, the empty state never shows. */}
          {isError && mentions ? (
            retry
          ) : (
            <output className="min-w-0 text-xs text-fg-muted">{note}</output>
          )}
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
      {({ name, icon, detail, isChosen }) => (
        <span className="flex min-w-0 flex-1 items-center gap-space-sm pointer-coarse:min-h-9">
          {icon}
          <span className="min-w-0 flex-1 truncate" title={name}>
            {name}
          </span>
          {detail && (
            <span className="max-w-36 shrink-0 truncate text-xs text-fg-muted">
              {detail}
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

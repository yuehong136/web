import { FileSearch, X } from 'lucide-react'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { useScopedDocuments } from '@/hooks/use-scoped-documents'
import {
  DocumentScopeContext,
  type DocumentScope,
} from '@/lib/chat/document-scope'
import { cn } from '@/lib/utils'
import './document-scope.css'

const NONE: readonly string[] = []

/** The chosen documents inside the composer, each with a way to drop it. */
export function DocumentScopeChips({
  scope: { datasetIds, docIds, setDocIds },
  disabled = false,
}: {
  scope: DocumentScope
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const documents = useScopedDocuments(datasetIds, docIds)
  if (!documents.length) return null
  return (
    <ul className="document-scope" aria-label={t('chat.scope.chosen')}>
      {documents.map(({ id, name, isGone }) => {
        const label =
          name ?? t(isGone ? 'chat.scope.gone' : 'chat.scope.unnamed')
        return (
          <li
            key={id}
            className={cn(
              'document-scope-chip',
              isGone && 'document-scope-chip-gone',
            )}
          >
            {name && <FileKindTile name={name} size="xs" />}
            <span className="min-w-0 truncate" title={name}>
              {label}
            </span>
            <button
              type="button"
              disabled={disabled}
              aria-label={t('chat.scope.remove', { name: label })}
              onClick={(event) => {
                // The button leaves with the chip.
                event.currentTarget.form
                  ?.querySelector('textarea')
                  ?.focus({ preventScroll: true })
                setDocIds(docIds.filter((other) => other !== id))
              }}
            >
              <X aria-hidden="true" className="size-icon-xs" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Under a sent question: the documents its answer was limited to. */
export function QuestionScope({ docIds }: { docIds?: readonly string[] }) {
  return docIds?.length ? <LimitedTo docIds={docIds} /> : null
}

function LimitedTo({ docIds }: { docIds: readonly string[] }) {
  const { t, i18n } = useTranslation()
  const scope = useContext(DocumentScopeContext)
  const documents = useScopedDocuments(scope?.datasetIds ?? NONE, docIds)
  const names = documents.map(
    ({ name, isGone }) => name ?? (isGone ? t('chat.scope.gone') : undefined),
  )
  const text = names.every((name) => name !== undefined)
    ? t('chat.scope.asked', {
        names: new Intl.ListFormat(i18n.language, {
          style: 'narrow',
          type: 'conjunction',
        }).format(names),
      })
    : t('chat.scope.askedCount', { count: docIds.length })
  return (
    <p
      data-question-scope
      title={text}
      className="mt-space-xs flex items-start gap-space-xs text-xs text-fg-muted"
    >
      <FileSearch
        aria-hidden="true"
        className="mt-space-2xs size-icon-xs shrink-0"
      />
      <span className="line-clamp-3 min-w-0 wrap-anywhere">{text}</span>
    </p>
  )
}

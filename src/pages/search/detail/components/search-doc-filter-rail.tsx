import { memo, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTranslation } from 'react-i18next'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { DocAgg } from '@/types/search'

interface SearchDocFilterRailProps {
  disabled?: boolean
  docAggs: DocAgg[]
  /** null means all documents; [] intentionally means no documents. */
  selectedDocIds: string[] | null
  onSelectionChange: (docIds: string[] | null) => void
  hasSummary?: boolean
}
const PAGE_SIZE = 100

function SearchDocFilterRail({
  disabled = false,
  docAggs,
  selectedDocIds,
  onSelectionChange,
  hasSummary,
}: SearchDocFilterRailProps) {
  const { t } = useTranslation()
  const id = useId()
  const disclosure = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const selected = useMemo(
    () => new Set(selectedDocIds ?? docAggs.map((doc) => doc.doc_id)),
    [docAggs, selectedDocIds],
  )
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return docAggs
    return docAggs.filter((doc) => doc.doc_name?.toLowerCase().includes(term))
  }, [docAggs, query])
  if (!docAggs.length) return null
  const pages = Math.ceil(matches.length / PAGE_SIZE)
  const currentPage = Math.max(0, Math.min(page, pages - 1))
  const visible = matches.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  )
  const toggle = (docId: string) => {
    // Filtering the visible names must never drop selected documents off page.
    const next = new Set(selected)
    if (next.has(docId)) next.delete(docId)
    else next.add(docId)
    onSelectionChange([...next])
  }
  const caption = (
    <>
      {t('searchPage.workspace.sources')}
      <span className="text-xs font-normal text-fg-muted tabular-nums">
        {selected.size}/{docAggs.length}
      </span>
    </>
  )
  return (
    <fieldset className="min-w-0 rounded-radius-xl border border-line-subtle bg-surface p-space-sm">
      <legend className="sr-only">{t('searchPage.workspace.sources')}</legend>
      <div className="flex min-h-[var(--control-height-sm)] items-center justify-between gap-space-xs px-space-xs">
        <span
          aria-hidden
          className="hidden items-center gap-space-xs text-sm font-semibold text-fg @3xl:flex"
        >
          {caption}
        </span>
        <button
          ref={disclosure}
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((open) => !open)}
          className="flex min-h-[var(--control-height-sm)] min-w-0 flex-1 items-center gap-space-xs rounded-radius-sm text-left text-sm font-medium text-fg focus-ring @3xl:hidden"
        >
          {caption}
          <ChevronDown
            aria-hidden
            className={cn(
              'size-icon-sm shrink-0 text-fg-muted',
              expanded && 'rotate-180',
            )}
          />
        </button>
        {selectedDocIds !== null && (
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={(event) => {
              // Reset disappears. Keep a keyboard user in this filter.
              if (event.detail === 0) {
                disclosure.current?.focus({ preventScroll: true })
                // The disclosure is hidden in a wide column.
                if (!disclosure.current?.matches(':focus')) {
                  panel.current
                    ?.querySelector<HTMLElement>(
                      'input[type="search"], [role="checkbox"]',
                    )
                    ?.focus()
                }
              }
              onSelectionChange(null)
            }}
          >
            {t('searchPage.workspace.reset')}
          </Button>
        )}
      </div>
      <div
        id={id}
        ref={panel}
        className={cn('pt-space-xs', !expanded && 'hidden @3xl:block')}
      >
        {hasSummary && (
          <p className="px-space-xs pb-space-sm text-xs leading-relaxed text-fg-muted">
            {t('searchPage.workspace.filterHint')}
          </p>
        )}
        {docAggs.length > 6 && (
          <Input
            type="search"
            aria-label={t('searchPage.workspace.findDocument')}
            placeholder={t('searchPage.workspace.findDocument')}
            className="mb-space-sm"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(0)
            }}
          />
        )}
        <div className="max-h-52 space-y-space-xs overflow-y-auto @3xl:max-h-96 @3xl:overscroll-contain">
          {!visible.length && (
            <output className="block p-space-xs text-sm text-fg-muted">
              {t('searchPage.workspace.noDocuments')}
            </output>
          )}
          {visible.map((doc, index) => {
            const checkboxId = `${id}-${currentPage}-${index}`
            const name =
              doc.doc_name || t('searchPage.workspace.mapUntitledDocument')
            return (
              <div
                key={doc.doc_id}
                className="flex min-w-0 items-center gap-space-xs rounded-radius-md hover:bg-fill-hover"
              >
                <Label
                  htmlFor={checkboxId}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-space-sm p-space-xs text-sm"
                >
                  <Checkbox
                    id={checkboxId}
                    disabled={disabled}
                    checked={selected.has(doc.doc_id)}
                    onCheckedChange={() => toggle(doc.doc_id)}
                  />
                  <FileKindTile name={name} size="xs" />
                  <span
                    className="min-w-0 flex-1 truncate text-fg"
                    title={name}
                  >
                    {name}
                  </span>
                  <span
                    className="text-xs text-fg-muted tabular-nums"
                    title={t('searchPage.workspace.documentMatches', {
                      count: doc.count,
                    })}
                  >
                    <span aria-hidden>{doc.count}</span>
                    <span className="sr-only">
                      {t('searchPage.workspace.documentMatches', {
                        count: doc.count,
                      })}
                    </span>
                  </span>
                </Label>
                {docAggs.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-space-xs text-xs"
                    aria-label={t('searchPage.workspace.onlyDocument', {
                      name,
                    })}
                    disabled={
                      disabled ||
                      (selected.size === 1 && selected.has(doc.doc_id))
                    }
                    onClick={(event) => {
                      // "Only" becomes disabled as soon as this is the sole selection.
                      if (event.detail === 0) {
                        event.currentTarget.ownerDocument
                          .getElementById(checkboxId)
                          ?.focus({ preventScroll: true })
                      }
                      onSelectionChange([doc.doc_id])
                    }}
                  >
                    {t('searchPage.workspace.only')}
                  </Button>
                )}
              </div>
            )
          })}
        </div>
        {pages > 1 && (
          <div className="mt-space-base flex items-center justify-between gap-space-xs">
            <Button
              variant="ghost"
              size="sm"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              {t('searchPage.pagination.previous')}
            </Button>
            <span className="text-xs text-fg-muted">
              {currentPage + 1}/{pages}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={currentPage + 1 === pages}
              onClick={() => setPage(currentPage + 1)}
            >
              {t('searchPage.pagination.next')}
            </Button>
          </div>
        )}
      </div>
    </fieldset>
  )
}

export default memo(SearchDocFilterRail)

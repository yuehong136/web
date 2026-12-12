import { Label } from '@/components/ui/label'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp, FileText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import type { RetrievalDocOption } from './types'

interface DocFilterPanelProps {
  options: RetrievalDocOption[]
  selectedDocIds: string[]
  open: boolean
  onToggle: () => void
  onDocFilter: (docId: string, checked: boolean) => void
  onClear: () => void
  onSelectAll: () => void
}

export function DocFilterPanel({
  options,
  selectedDocIds,
  open,
  onToggle,
  onDocFilter,
  onClear,
  onSelectAll,
}: DocFilterPanelProps) {
  const { t } = useTranslation()
  if (!options.length && !selectedDocIds.length) return null
  return (
    <div className="mt-space-xs border-y border-line-subtle py-space-xs">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={open ? 'search-document-options' : undefined}
          className="flex min-h-[var(--control-height-sm)] items-center gap-space-xs rounded-radius-sm text-sm font-medium text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-line-focus"
        >
          <FileText className="size-icon-sm" />
          <span>{t('knowledge.search.docFilter')}</span>
          {selectedDocIds.length > 0 && <Badge>{selectedDocIds.length}</Badge>}
          {open ? (
            <ChevronUp className="size-icon-sm" />
          ) : (
            <ChevronDown className="size-icon-sm" />
          )}
        </button>
        <div className="flex flex-wrap items-center gap-space-sm">
          {selectedDocIds.length > 0 && (
            <Button size="sm" variant="ghost" onClick={onClear}>
              {t('knowledge.search.scope.clearDocuments')}
            </Button>
          )}
          {open &&
            options.length > 1 &&
            selectedDocIds.length !== options.length && (
              <Button size="sm" variant="outline" onClick={onSelectAll}>
                {t('knowledge.search.scope.selectListed')}
              </Button>
            )}
        </div>
      </div>
      {open && (
        <div
          id="search-document-options"
          className="mt-space-sm space-y-space-sm"
        >
          <p className="text-xs text-fg-subtle">
            {t('knowledge.search.scope.documentHelp')}
          </p>
          <div className="flex flex-wrap gap-space-xs">
            {options.map((doc) => (
              <Label
                key={doc.doc_id}
                htmlFor={`search-document-${doc.doc_id}`}
                className="flex max-w-full min-w-0 cursor-pointer items-center gap-space-xs rounded-radius-full border border-line bg-sunken px-space-sm py-space-xs hover:bg-raised-hover"
              >
                <Checkbox
                  id={`search-document-${doc.doc_id}`}
                  checked={selectedDocIds.includes(doc.doc_id)}
                  onCheckedChange={(checked) =>
                    onDocFilter(doc.doc_id, checked === true)
                  }
                />
                <span className="max-w-xs min-w-0 truncate text-sm text-fg-muted">
                  {doc.doc_name}
                </span>
              </Label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

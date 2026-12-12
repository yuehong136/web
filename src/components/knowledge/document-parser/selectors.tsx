import { lazy, Suspense, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { ComboboxProps } from '@/components/ui/combobox'
import { Spinner } from '@/components/ui/spinner'
import { Label } from '@/components/ui/label'
import type { ParserPipeline } from './catalog'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { useDocumentParserPipelines } from '@/hooks/use-document-parser-pipelines'
import { resolveLocalizedText } from '@/lib/agent'
import {
  DOCUMENT_PARSER_TYPE_LABELS,
  DocumentParserType,
} from '@/types/document-parser'
import type { Document } from '@/types/api'
import { requiredSourceParser } from './draft'

const prefix = 'knowledge.documents.chunkMethodModal.'

export function ParserModeSelector({
  value,
  onChange,
  disabled,
}: {
  value: 1 | 2
  onChange: (value: 1 | 2) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const groupId = useId()
  return (
    <div className="space-y-space-sm">
      <div id={groupId} className="text-sm font-medium text-fg">
        {t(`${prefix}parseMethod`)}
      </div>
      <RadioGroup
        aria-labelledby={groupId}
        value={String(value)}
        onValueChange={(value) => onChange(Number(value) as 1 | 2)}
        disabled={disabled}
        className="flex gap-space-lg"
      >
        {[1, 2].map((mode) => (
          <Label
            key={mode}
            htmlFor={`${groupId}-${mode}`}
            className="flex items-center gap-space-xs"
          >
            <RadioGroupItem id={`${groupId}-${mode}`} value={String(mode)} />
            <span>
              {t(`${prefix}${mode === 1 ? 'builtin' : 'selectPipeline'}`)}
            </span>
          </Label>
        ))}
      </RadioGroup>
    </div>
  )
}

export function DocumentBuiltinSelector({
  document,
  value,
  onChange,
  disabled,
}: {
  document: Document
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const required = requiredSourceParser(document)
  const options = Object.values(DocumentParserType).map((parser) => ({
    value: parser,
    label: DOCUMENT_PARSER_TYPE_LABELS[parser],
    disabled: !!required && required !== parser,
  }))
  return (
    <div className="space-y-space-sm">
      <SelectWithSearch
        value={value}
        onChange={onChange}
        options={options}
        disabled={disabled}
        placeholder={
          value === 'general' ? value : t(`${prefix}parserPlaceholder`)
        }
        emptyText={t(`${prefix}parserEmpty`)}
      />
      {required && (
        <p className="text-xs text-fg-muted">
          {t(`${prefix}sourceParserHint`)}
        </p>
      )}
    </div>
  )
}

// Only the pipeline mode needs Base UI and its floating list.
const PipelineCombobox = lazy(() =>
  import('@/components/ui/combobox').then(({ Combobox }) => ({
    default: Combobox,
  })),
)

interface PipelineSelectorProps extends Pick<
  ComboboxProps,
  'id' | 'aria-invalid' | 'aria-describedby'
> {
  value: string
  onChange: (value: string) => void
  datasetId: string
  tenantId: string
  actorKey: number
  disabled: boolean
}

export function DocumentPipelineSelector(props: PipelineSelectorProps) {
  const { actorKey, datasetId, tenantId } = props
  return (
    <PipelineSearch
      key={JSON.stringify([actorKey, datasetId, tenantId])}
      {...props}
    />
  )
}

function PipelineSearch({
  value,
  onChange,
  datasetId,
  tenantId,
  actorKey,
  disabled,
  ...control
}: PipelineSelectorProps) {
  const { t } = useTranslation()
  const [keywords, setKeywords] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const catalog = useDocumentParserPipelines({
    page,
    open,
    datasetId,
    tenantId,
    actorKey,
    keywords,
    selectedId: value,
  })
  const toOption = (row: ParserPipeline) => ({
    value: row.id,
    label: resolveLocalizedText(row.title, t(`${prefix}untitledPipeline`)),
  })
  const rows = [...new Map(catalog.rows.map((row) => [row.id, row])).values()]
  const selected = catalog.selectedRow ? toOption(catalog.selectedRow) : null
  const loadingText = t(`${prefix}pipelineLoading`)
  const paged = page > 1 || catalog.hasNextPage
  const retry = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={catalog.retry}
      disabled={disabled}
    >
      {t('common.retry')}
    </Button>
  )
  return (
    <div className="space-y-space-sm">
      <Suspense fallback={<Spinner size="sm" label={loadingText} />}>
        <PipelineCombobox
          {...control}
          value={selected}
          onValueChange={(option) => {
            catalog.rememberSelection(option.value)
            onChange(option.value)
          }}
          options={rows.map(toOption)}
          search={keywords}
          onOpenChange={setOpen}
          onSearchChange={(next) => {
            setPage(1)
            setKeywords(next)
          }}
          disabled={disabled}
          label={t(`${prefix}pipelineSearch`)}
          placeholder={t(`${prefix}pipelineSearch`)}
          loading={catalog.isPending}
          loadingText={loadingText}
          emptyText={t(
            paged ? `${prefix}pipelinePageEmpty` : `${prefix}pipelineEmpty`,
          )}
          error={
            catalog.isError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-space-sm p-space-sm text-sm text-danger-fg"
              >
                {t(`${prefix}pipelineError`)}
                {retry}
              </div>
            )
          }
          footer={
            paged && (
              <div className="flex items-center justify-between border-t border-line-subtle p-space-xs">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t('common.previousPage')}
                </Button>
                <output className="text-xs text-fg-muted">
                  {t(`${prefix}pipelinePage`, { page })}
                </output>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!catalog.hasNextPage}
                  onClick={() => setPage(page + 1)}
                >
                  {t('common.nextPage')}
                </Button>
              </div>
            )
          }
        />
      </Suspense>
      {catalog.selectedLoading && (
        <output className="block text-sm text-fg-muted">{loadingText}</output>
      )}
      {catalog.selectedUnavailable && (
        <output className="block text-sm break-all text-warning-fg">
          {t(`${prefix}pipelineUnavailable`)} <span>{value}</span>
          {catalog.selectedFailed && !catalog.isError && retry}
        </output>
      )}
      <p className="text-xs text-fg-muted">{t(`${prefix}pipelineTip`)}</p>
    </div>
  )
}

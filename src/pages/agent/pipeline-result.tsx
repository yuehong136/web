import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CircleStop, Download, FileQuestion, Hourglass } from 'lucide-react'
import { DocumentImagePreviewProvider } from '@/components/knowledge/document-image'
import { DetailTemplate } from '@/components/page-templates/detail-template'
import { CollectionSkeleton } from '@/components/patterns/collection-skeleton'
import { FilterSearch } from '@/components/patterns/filter-bar'
import { InlineStats } from '@/components/patterns/inline-stats'
import {
  PageEmptyState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { ToolbarRow } from '@/components/patterns/toolbar-row'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Spinner } from '@/components/ui/spinner'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { useFetchMessageTrace } from '@/hooks/use-agent-request'
import { useIsLeaving } from '@/hooks/use-is-leaving'
import { useIsPhone } from '@/hooks/use-media-query'
import { useSearchDraft } from '@/hooks/use-search-draft'
import { getCurrentLanguage } from '@/locales/i18n'
import {
  downloadJsonFile,
  findLastFailureMessage,
  findPipelineEndOutput,
  pipelineTraceStatus,
} from './features/pipeline-workbench/utils'
import { PipelineRuntimeStatus } from './features/pipeline-workbench/types'
import {
  ChunkDetail,
  ChunkList,
  JsonTools,
  JsonView,
  RunDetails,
} from './pipeline-result-components'
import {
  buildPipelineResultSummary,
  createDisplayJson,
  filterPipelineChunks,
  findChunkList,
  getProcessedFileName,
  normalizePipelineOutputChunks,
  type PipelineOutputChunk,
  PipelineResultChunkType,
  PipelineResultView,
} from './pipeline-result-utils'
import './pipeline-result.css'

/** What one run of a pipeline produced, to read chunk by chunk. */
export default function PipelineResultPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const [params] = useSearchParams()
  const messageId = params.get('id') || ''
  const agentId = params.get('agent_id') || ''
  const pipelineName =
    params.get('agent_title') || t('flow.pipelineResult.fallbackPipeline')
  const pipelinePath = `/agent/${encodeURIComponent(agentId)}`

  const trace = useFetchMessageTrace(agentId, messageId)
  const { data: steps, isError } = trace
  const output = useMemo(
    () => (isError ? undefined : findPipelineEndOutput(steps)),
    [steps, isError],
  )
  const chunks = useMemo(() => normalizePipelineOutputChunks(output), [output])
  const totals = useMemo(() => buildPipelineResultSummary(chunks), [chunks])

  if (!agentId || !messageId)
    return (
      <PageErrorState
        title={t('flow.pipelineResult.missingTitle')}
        description={t('flow.pipelineResult.missingDescription')}
        onRetry={() => navigate('/agents')}
        retryLabel={t('flow.pipelineResult.backToAgents')}
      />
    )

  const number = new Intl.NumberFormat(getCurrentLanguage())
  const stats = [
    { key: 'chunks', value: totals.totalChunks },
    { key: 'characters', value: totals.totalTextCharacters },
    { key: 'vectorized', value: totals.vectorizedChunks },
  ].flatMap(({ key, value }) =>
    value
      ? [
          {
            key,
            label: t(`flow.pipelineResult.stats.${key}`),
            value: number.format(value),
          },
        ]
      : [],
  )
  const ids = [
    { label: 'pipelineId', value: agentId },
    { label: 'runId', value: messageId },
    { label: 'documentId', value: params.get('doc_id') },
    { label: 'fileType', value: params.get('extension') },
    { label: 'uploaderId', value: params.get('created_by') },
  ].flatMap(({ label, value }) =>
    value ? [{ label: t(`flow.pipelineResult.details.${label}`), value }] : [],
  )

  // It stays where it is while it reads again, and says that it does.
  const reload = (
    <Button
      variant={isError ? 'outline' : 'default'}
      aria-busy={trace.isLoading}
      leftIcon={trace.isLoading ? <Spinner size="sm" /> : undefined}
      onClick={() => void trace.refetch()}
    >
      {t(isError ? 'common.retry' : 'common.refresh')}
    </Button>
  )
  const state = isError ? (
    <PageErrorState
      title={t('flow.pipelineResult.loadFailedTitle')}
      description={t('flow.pipelineResult.loadFailedDescription')}
      action={reload}
    />
  ) : (
    runState({
      status: pipelineTraceStatus(steps),
      started: steps.length > 0,
      // The step that failed says why; the last step repeats it.
      reason: findLastFailureMessage(steps),
      openPipeline: (
        <Button asChild variant="outline">
          <Link to={pipelinePath}>{t('flow.pipelineResult.openPipeline')}</Link>
        </Button>
      ),
      reload,
      t,
    })
  )

  return (
    <DetailTemplate
      title={
        getProcessedFileName(output) ?? t('layout.pageTitles.pipelineResult')
      }
      crumbs={[{ label: pipelineName, to: pipelinePath }]}
      subline={
        // One line: a total without room for it is left out.
        stats.length ? (
          <InlineStats items={stats} className="max-h-4 overflow-hidden" />
        ) : undefined
      }
      actions={[
        {
          key: 'details',
          label: t('flow.pipelineResult.details.title'),
          // Beside the title on phones, too: it opens a note, not a page.
          primary: true,
          control: <RunDetails items={ids} />,
        },
        {
          key: 'download',
          label: t('flow.pipelineResult.downloadJson'),
          icon: <Download aria-hidden="true" className="size-icon-sm" />,
          size: 'sm',
          variant: 'outline',
          disabled: !hasOutput(output),
          onSelect: () =>
            downloadJsonFile(
              output,
              `${getProcessedFileName(output) ?? pipelineName}.json`,
            ),
        },
      ]}
      state={trace.isPlaceholderData ? 'loading' : state ? 'error' : 'content'}
      loadingState={
        <div className="h-full w-full">
          <CollectionSkeleton
            view="list"
            label={t('flow.pipelineResult.loading')}
          />
        </div>
      }
      errorState={state}
      bodyScroll="none"
    >
      {phone && stats.length ? (
        <InlineStats items={stats} className="px-space-md pt-space-sm" />
      ) : null}
      <DocumentImagePreviewProvider resetKey={messageId}>
        <Reader
          key={messageId}
          chunks={chunks}
          totals={totals}
          output={output}
          phone={phone}
        />
      </DocumentImagePreviewProvider>
    </DetailTemplate>
  )
}

/** What to say instead of a result, or null when the run produced one. */
function runState({
  status,
  started,
  reason,
  openPipeline,
  reload,
  t,
}: {
  status?: PipelineRuntimeStatus
  started: boolean
  reason?: string
  openPipeline: ReactNode
  reload: ReactNode
  t: ReturnType<typeof useTranslation>['t']
}) {
  if (status === PipelineRuntimeStatus.SUCCESS) return null
  if (status === PipelineRuntimeStatus.STOPPED)
    return (
      <PageEmptyState
        icon={<CircleStop aria-hidden="true" className="size-icon-lg" />}
        title={t('flow.pipelineResult.stoppedTitle')}
        description={t('flow.pipelineResult.stoppedDescription')}
        action={openPipeline}
      />
    )
  if (status)
    return (
      <PageErrorState
        title={t('flow.pipelineResult.failedTitle')}
        description={
          <span className="wrap-anywhere whitespace-pre-wrap">
            {reason?.replace('[ERROR]', '').trim() ||
              t('flow.pipelineResult.failedDescription')}
          </span>
        }
        action={openPipeline}
      />
    )
  const key = started ? 'running' : 'gone'
  const Icon = started ? Hourglass : FileQuestion
  return (
    <PageEmptyState
      icon={<Icon aria-hidden="true" className="size-icon-lg" />}
      title={t(`flow.pipelineResult.${key}Title`)}
      description={t(`flow.pipelineResult.${key}Description`)}
      action={
        <>
          {openPipeline}
          {reload}
        </>
      }
    />
  )
}

const { All, Text, Table, Image, Other } = PipelineResultChunkType

function Reader({
  chunks,
  totals,
  output,
  phone,
}: {
  chunks: PipelineOutputChunk[]
  totals: ReturnType<typeof buildPipelineResultSummary>
  output: unknown
  phone: boolean
}) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState(() =>
    chunkInAddress(params.get('chunk'), chunks.length),
  )
  // On phones the chunk is a sheet over the list.
  const [open, setOpen] = useState(selected !== undefined)
  const [query, setQuery] = useState('')
  const search = useSearchDraft(query, setQuery)
  const [type, setType] = useState(All)
  // An output that holds no chunks to read can only be shown as it is.
  const [view, setView] = useState(
    hasOutput(output) && !chunks.length && findChunkList(output)?.length !== 0
      ? PipelineResultView.Json
      : PipelineResultView.Chunks,
  )
  const list = useRef<HTMLOListElement>(null)

  const wanted = useDeferredValue(query)
  const order = useMemo(
    () => new Map(chunks.map((chunk, index) => [chunk, index])),
    [chunks],
  )
  const shown = useMemo(
    () => filterPipelineChunks(chunks, wanted, type),
    [chunks, wanted, type],
  )
  const at = Math.max(
    0,
    shown.findIndex((chunk) => order.get(chunk) === selected),
  )
  const chunk = shown.at(at)
  const index = chunk && order.get(chunk)!
  const select = useCallback((next: number) => {
    setSelected(next)
    setOpen(true)
  }, [])
  const step = (by: number) => {
    const next = shown[at + by]
    return next && (() => select(order.get(next)!))
  }

  // Holding an arrow key passes many chunks: the address gets the last one.
  const address = selected === undefined || (phone && !open) ? null : selected
  const isLeaving = useIsLeaving()
  useEffect(() => {
    const value = address === null ? null : String(address + 1)
    if (isLeaving || params.get('chunk') === value) return
    const timer = setTimeout(
      () =>
        setParams(
          (current) => {
            const next = new URLSearchParams(current)
            if (value) next.set('chunk', value)
            else next.delete('chunk')
            return next
          },
          { replace: true, preventScrollReset: true },
        ),
      250,
    )
    return () => clearTimeout(timer)
  }, [address, isLeaving, params, setParams])

  const json = useMemo(
    () =>
      view === PipelineResultView.Json
        ? (JSON.stringify(createDisplayJson(output), null, 2) ?? '')
        : '',
    [output, view],
  )
  const counts = {
    [All]: totals.totalChunks,
    [Text]: totals.textChunks,
    [Table]: totals.tableChunks,
    [Image]: totals.imageChunks,
    [Other]: totals.otherChunks,
  }
  const types = [All, Text, Table, Image, Other].filter((key) => counts[key])
  const focusList = () =>
    list.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
  // The button that asked for all chunks is gone when the list is back.
  const returning = useRef(false)
  const reset = () => {
    returning.current = true
    setQuery('')
    search.reset()
    setType(All)
  }
  const toList = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' || event.nativeEvent.isComposing) return
    if (!(event.target instanceof HTMLInputElement)) return
    event.preventDefault()
    focusList()
  }

  const detail = chunk && index !== undefined && (
    <ChunkDetail
      chunk={chunk}
      index={index}
      query={wanted}
      onPrevious={at > 0 ? step(-1) : undefined}
      onNext={step(1)}
      onClose={phone ? () => setOpen(false) : undefined}
    />
  )

  const typeFilter =
    view === PipelineResultView.Chunks && types.length > 2 ? (
      <ToolbarRow>
        <SegmentedControl
          aria-label={t('flow.pipelineResult.typeFilter')}
          size="sm"
          value={type}
          onValueChange={setType}
          options={types.map((value) => ({
            value,
            label: (
              <>
                {t(`flow.pipelineResult.types.${value}`)}{' '}
                <span className="text-xs text-fg-subtle tabular-nums">
                  {counts[value]}
                </span>
              </>
            ),
          }))}
        />
      </ToolbarRow>
    ) : null

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="flex flex-wrap items-center gap-space-sm border-b border-line-subtle px-space-md py-space-sm"
        onKeyDown={toList}
      >
        {view === PipelineResultView.Chunks && chunks.length ? (
          <>
            <div className="min-w-0 flex-1 md:w-64 md:flex-none">
              <FilterSearch
                value={search.text}
                onChange={search.setText}
                onComposingChange={search.setComposing}
                placeholder={t('flow.pipelineResult.search')}
              />
            </div>
            {phone ? null : typeFilter}
            <output
              aria-live="polite"
              className="text-xs text-fg-muted tabular-nums empty:hidden"
            >
              {wanted
                ? t('flow.pipelineResult.matches', { count: shown.length })
                : null}
            </output>
          </>
        ) : null}
        {view === PipelineResultView.Json ? <JsonTools json={json} /> : null}
        <SegmentedControl
          aria-label={t('flow.pipelineResult.view')}
          size="sm"
          className="ml-auto"
          value={view}
          onValueChange={setView}
          options={[
            {
              value: PipelineResultView.Chunks,
              label: t('flow.pipelineResult.chunksView'),
            },
            {
              value: PipelineResultView.Json,
              label: t('flow.pipelineResult.jsonView'),
            },
          ]}
        />
        {phone ? typeFilter : null}
      </div>

      {view === PipelineResultView.Json ? (
        <JsonView json={json} />
      ) : !chunks.length ? (
        <PageEmptyState
          title={t('flow.pipelineResult.emptyTitle')}
          description={t('flow.pipelineResult.emptyDescription')}
        />
      ) : !shown.length ? (
        <PageEmptyState
          title={t('flow.pipelineResult.noMatchTitle')}
          description={t('flow.pipelineResult.noMatchDescription')}
          action={
            <Button variant="outline" onClick={reset}>
              {t('flow.pipelineResult.showAll')}
            </Button>
          }
        />
      ) : (
        <div className="pipeline-reader">
          <ChunkList
            ref={(element) => {
              list.current = element
              if (!element || !returning.current) return
              returning.current = false
              focusList()
            }}
            chunks={shown}
            order={order}
            query={wanted}
            selected={phone && !open ? undefined : index}
            onSelect={select}
            follow={!phone}
          />
          {phone ? null : detail}
        </div>
      )}

      <Sheet open={phone && open} onOpenChange={setOpen}>
        <SheetContent
          showCloseButton={false}
          className="h-full w-full gap-0 p-0 sm:max-w-full"
          finalFocus={() =>
            list.current?.querySelector<HTMLElement>(
              `[data-chunk="${index}"]`,
            ) ?? true
          }
        >
          <SheetTitle className="sr-only">
            {t('flow.pipelineResult.chunk', { no: (index ?? 0) + 1 })}
          </SheetTitle>
          <SheetDescription className="sr-only">
            {t('flow.pipelineResult.sheetDescription')}
          </SheetDescription>
          {detail}
        </SheetContent>
      </Sheet>
    </div>
  )
}

const hasOutput = (output: unknown) =>
  output !== undefined && output !== null && output !== ''

/** The address counts from one, as the list does. */
function chunkInAddress(value: string | null, total: number) {
  const index = Number(value) - 1
  return Number.isInteger(index) && index >= 0 && index < total
    ? index
    : undefined
}

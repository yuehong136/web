import { memo, useEffect, useRef, type KeyboardEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  Braces,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  ImageIcon,
  Info,
  Table2,
  X,
} from 'lucide-react'
import { excerptAround } from '@/components/chat/reference-highlight'
import { ChunkContent } from '@/components/knowledge/chunk-content'
import { DocumentImage } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { copyToClipboardWithFeedback } from '@/lib/clipboard'
import { getCurrentLanguage } from '@/locales/i18n'
import {
  createDisplayJson,
  getChunkMetadataEntries,
  getChunkPages,
  getChunkText,
  getChunkType,
  getChunkVectorDimensions,
  getFieldText,
  markChunkText,
  plainChunkText,
  splitMatches,
  type PipelineOutputChunk,
  PipelineResultChunkType,
} from './pipeline-result-utils'

const ICONS = {
  [PipelineResultChunkType.All]: FileText,
  [PipelineResultChunkType.Text]: FileText,
  [PipelineResultChunkType.Table]: Table2,
  [PipelineResultChunkType.Image]: ImageIcon,
  [PipelineResultChunkType.Other]: Braces,
}
/** Characters in a row: its three lines, or so few that a match is in them. */
const EXCERPT = 180
const MATCH_EXCERPT = 64

const useCopy = () => {
  const { t } = useTranslation()
  return (text: string) =>
    void copyToClipboardWithFeedback(
      text,
      t('common.copied'),
      t('common.copyFailed'),
    )
}

const pagesLabel = (chunk: PipelineOutputChunk, t: TFunction) => {
  const pages = getChunkPages(chunk)
  return pages.length
    ? t('flow.pipelineResult.page', { pages: pages.join(', ') })
    : ''
}

function Matches({ text, query }: { text: string; query: string }) {
  return splitMatches(text, query).map((part, at) =>
    at % 2 ? <mark key={at}>{part}</mark> : part,
  )
}

interface ChunkRowProps {
  chunk: PipelineOutputChunk
  index: number
  query: string
  selected: boolean
  /** The one row Tab stops at. */
  entry: boolean
  onSelect: (index: number) => void
  t: TFunction
}

const ChunkRow = memo(function ChunkRow({
  chunk,
  index,
  query,
  selected,
  entry,
  onSelect,
  t,
}: ChunkRowProps) {
  const type = getChunkType(chunk)
  const Icon = ICONS[type]
  const text = plainChunkText(chunk)
  // It may match by its number, or by what was derived from it.
  const matches = splitMatches(text, query).length > 1
  return (
    <li className="pipeline-chunk">
      <button
        type="button"
        data-chunk={index}
        aria-current={selected || undefined}
        tabIndex={entry ? 0 : -1}
        onClick={() => onSelect(index)}
      >
        <span className="flex items-center gap-space-xs text-xs whitespace-nowrap text-fg-muted tabular-nums">
          <span className="font-medium">#{index + 1}</span>
          {type === PipelineResultChunkType.Text ? null : (
            <>
              <Icon aria-hidden="true" className="ml-space-xs size-icon-xs" />
              {t(`flow.pipelineResult.kinds.${type}`)}
            </>
          )}
          <span className="ml-auto min-w-0 truncate">
            {pagesLabel(chunk, t)}
          </span>
        </span>
        <span
          className={`line-clamp-3 text-sm leading-relaxed wrap-anywhere ${text ? 'text-fg' : 'text-fg-muted'}`}
        >
          {text ? (
            <Matches
              text={
                matches
                  ? excerptAround(text, [query], MATCH_EXCERPT)
                  : excerptAround(text, [], EXCERPT)
              }
              query={query}
            />
          ) : (
            t('flow.pipelineResult.noText')
          )}
        </span>
      </button>
    </li>
  )
})

interface ChunkListProps {
  chunks: PipelineOutputChunk[]
  /** Where each chunk stands in the whole output. */
  order: Map<PipelineOutputChunk, number>
  query: string
  selected?: number
  onSelect: (index: number) => void
  /** Arrow keys choose as they move; otherwise they only move. */
  follow: boolean
  ref?: Ref<HTMLOListElement>
}

/** The chunks that match, one Tab stop that arrow keys walk through. */
export function ChunkList({
  chunks,
  order,
  query,
  selected,
  onSelect,
  follow,
  ref,
}: ChunkListProps) {
  const { t } = useTranslation()
  const list = useRef<HTMLOListElement>(null)
  // The chosen row stays in view when the address names it, a filter goes, or
  // the reader steps on beside the list.
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current]')
      ?.scrollIntoView({ block: 'nearest' })
  }, [chunks, selected])

  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const rows = [...event.currentTarget.querySelectorAll('button')]
    const at = rows.findIndex((row) => row === document.activeElement)
    const next = {
      ArrowDown: at + 1,
      ArrowUp: at - 1,
      Home: 0,
      End: rows.length - 1,
    }[event.key]
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey)
      return
    event.preventDefault()
    const row = rows[next]
    if (!row) return
    row.focus()
    if (follow) onSelect(Number(row.dataset.chunk))
  }

  return (
    <ol
      ref={(element) => {
        list.current = element
        if (typeof ref === 'function') ref(element)
        else if (ref) ref.current = element
      }}
      aria-label={t('flow.pipelineResult.listLabel')}
      className="pipeline-chunks scroll-area"
      onKeyDown={onKeyDown}
    >
      {chunks.map((chunk, at) => {
        const index = order.get(chunk)!
        return (
          <ChunkRow
            key={index}
            chunk={chunk}
            index={index}
            query={query}
            selected={index === selected}
            entry={selected === undefined ? at === 0 : index === selected}
            onSelect={onSelect}
            t={t}
          />
        )
      })}
    </ol>
  )
}

interface ChunkDetailProps {
  chunk: PipelineOutputChunk
  index: number
  query: string
  /** Undefined at either end of the list. */
  onPrevious?: () => void
  onNext?: () => void
  onClose?: () => void
}

/** One chunk to read: its picture, text, and what was derived from it. */
export function ChunkDetail({
  chunk,
  index,
  query,
  onPrevious,
  onNext,
  onClose,
}: ChunkDetailProps) {
  const { t } = useTranslation()
  const copy = useCopy()
  const number = new Intl.NumberFormat(getCurrentLanguage())
  const text = getChunkText(chunk)
  const dimensions = getChunkVectorDimensions(chunk)
  const fields = getChunkMetadataEntries(chunk)
  const image = typeof chunk.img_id === 'string' ? chunk.img_id : ''
  // Over the list it is a phone's sheet: larger targets.
  const size = onClose ? 'icon' : 'icon-sm'
  const name = t('flow.pipelineResult.chunk', { no: index + 1 })
  const facts = [
    t(`flow.pipelineResult.kinds.${getChunkType(chunk)}`),
    pagesLabel(chunk, t),
    text &&
      t('flow.pipelineResult.characters', {
        value: number.format(text.length),
      }),
    dimensions &&
      t('flow.pipelineResult.vector', {
        dimensions: number.format(dimensions),
      }),
  ].filter(Boolean)
  const derived = (['summary', 'keywords', 'questions'] as const).flatMap(
    (key) => {
      const content = getFieldText(chunk[key])
      // The text itself may be nothing but the summary.
      return content.trim() && content !== text ? [{ key, content }] : []
    },
  )
  return (
    <section
      aria-label={name}
      className="flex h-full min-h-0 min-w-0 flex-col bg-surface"
    >
      <header className="flex shrink-0 items-center gap-space-2xs border-b border-line-subtle py-space-sm pr-space-sm pl-space-md">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold text-fg">{name}</h2>
          <p className="truncate text-xs text-fg-muted tabular-nums">
            {facts.join(' · ')}
          </p>
        </div>
        {text ? (
          <Button
            variant="ghost"
            size={size}
            aria-label={t('flow.pipelineResult.copyText')}
            title={t('flow.pipelineResult.copyText')}
            onClick={() => copy(text)}
          >
            <Copy aria-hidden="true" className="size-icon-sm" />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size={size}
          aria-label={t('flow.pipelineResult.previous')}
          title={t('flow.pipelineResult.previous')}
          // Stays focusable at either end, so the keyboard keeps its place.
          aria-disabled={!onPrevious || undefined}
          className="pipeline-step"
          onClick={onPrevious}
        >
          <ChevronUp aria-hidden="true" className="size-icon-sm" />
        </Button>
        <Button
          variant="ghost"
          size={size}
          aria-label={t('flow.pipelineResult.next')}
          title={t('flow.pipelineResult.next')}
          aria-disabled={!onNext || undefined}
          className="pipeline-step"
          onClick={onNext}
        >
          <ChevronDown aria-hidden="true" className="size-icon-sm" />
        </Button>
        {onClose ? (
          <Button
            variant="ghost"
            size={size}
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X aria-hidden="true" className="size-icon-sm" />
          </Button>
        ) : null}
      </header>
      {/* Another chunk starts at its top. */}
      <div key={index} className="scroll-area min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-space-lg p-space-lg">
          {image ? (
            <DocumentImage
              source={{ kind: 'dataset', imageId: image }}
              alt={t('flow.pipelineResult.imageAlt', { no: index + 1 })}
              className="max-h-96 max-w-full rounded-radius-md object-contain"
              preview
            />
          ) : null}
          {text ? (
            <ChunkContent
              html={markChunkText(text, query)}
              className="text-sm leading-relaxed text-fg"
            />
          ) : image ? null : (
            <p className="text-sm text-fg-muted">
              {t('flow.pipelineResult.noText')}
            </p>
          )}
          {derived.map(({ key, content }) => (
            <section key={key} className="flex flex-col gap-space-xs">
              <h3 className="text-xs font-medium text-fg-muted">
                {t(`flow.pipelineResult.derived.${key}`)}
              </h3>
              <ChunkContent
                html={markChunkText(content, query)}
                className="text-sm leading-relaxed text-fg"
              />
            </section>
          ))}
          {fields.length ? (
            <details className="border-t border-line-subtle pt-space-base">
              <summary className="w-fit cursor-pointer rounded-radius-sm text-xs font-medium text-fg-muted focus-ring hover:text-fg">
                {t('flow.pipelineResult.fields')}
              </summary>
              <dl className="mt-space-sm flex flex-col gap-space-sm text-xs">
                {fields.map(({ key, value }) => (
                  <div key={key}>
                    <dt className="font-mono text-fg-subtle">{key}</dt>
                    <dd className="font-mono wrap-anywhere whitespace-pre-wrap text-fg-muted">
                      {typeof value === 'string'
                        ? value
                        : JSON.stringify(createDisplayJson(value))}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/** Lines a block of JSON holds; blocks far from view are not laid out. */
const BLOCK_LINES = 200

/** The whole output as it is, but for vectors nobody can read. */
export function JsonView({ json }: { json: string }) {
  const { t } = useTranslation()
  const lines = json.split('\n')
  const blocks = Array.from(
    { length: Math.ceil(lines.length / BLOCK_LINES) },
    (_, at) => lines.slice(at * BLOCK_LINES, (at + 1) * BLOCK_LINES).join('\n'),
  )
  return (
    <section
      aria-label={t('flow.pipelineResult.jsonView')}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be reachable by keyboard
      tabIndex={0}
      className="scroll-area min-h-0 flex-1 overflow-y-auto focus-ring-inset"
    >
      <pre className="pipeline-json p-space-md font-mono text-xs leading-relaxed wrap-anywhere whitespace-pre-wrap text-fg">
        {blocks.map((block, at) => (
          <code key={at}>
            {block}
            {at < blocks.length - 1 ? '\n' : ''}
          </code>
        ))}
      </pre>
    </section>
  )
}

/** What the JSON leaves out, and a way to take the rest along. */
export function JsonTools({ json }: { json: string }) {
  const { t } = useTranslation()
  const copy = useCopy()
  return (
    <>
      <p className="min-w-0 flex-1 text-xs text-fg-muted">
        {t('flow.pipelineResult.jsonHint')}
      </p>
      <Button variant="ghost" size="sm" onClick={() => copy(json)}>
        <Copy aria-hidden="true" className="size-icon-sm" />
        {t('common.copy')}
      </Button>
    </>
  )
}

/** The ids somebody needs to look a run up elsewhere, out of the way. */
export function RunDetails({
  items,
}: {
  items: { label: string; value: string }[]
}) {
  const { t } = useTranslation()
  const copy = useCopy()
  const title = t('flow.pipelineResult.details.title')
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={title}
          className="max-md:size-11"
        >
          <Info aria-hidden="true" className="size-icon-sm" />
          <span className="max-md:hidden">{title}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={title} className="w-80">
        <dl className="flex flex-col gap-space-sm">
          {items.map(({ label, value }) => (
            <div key={label} className="flex items-center gap-space-sm">
              <div className="min-w-0 flex-1">
                <dt className="text-xs text-fg-subtle">{label}</dt>
                <dd className="font-mono text-xs wrap-anywhere text-fg">
                  {value}
                </dd>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('flow.pipelineResult.details.copy', {
                  name: label,
                })}
                title={t('flow.pipelineResult.details.copy', { name: label })}
                onClick={() => copy(value)}
              >
                <Copy aria-hidden="true" className="size-icon-sm" />
              </Button>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  )
}

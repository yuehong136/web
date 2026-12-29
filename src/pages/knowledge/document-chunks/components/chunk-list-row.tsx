import { Copy, Edit2, Maximize2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { DocumentImage } from '@/components/knowledge/document-image'
import { Button, Checkbox, Switch, Tooltip } from '@/components/ui'
import { ChunkContent } from '@/components/knowledge/chunk-content'
import { cn, copyToClipboard } from '@/lib/utils'
import type { ChunkData, TextMode } from '../types'
import { countCharacters } from '../utils'

interface ChunkListRowProps {
  chunk: ChunkData
  sliceNo: number
  pageNo?: number
  /** The page is a slide of a presentation. */
  isSlide?: boolean
  isActive: boolean
  isCreated?: boolean
  isSelected: boolean
  /** The source panel marks where this chunk stands. */
  isLocated?: boolean
  documentDisabled?: boolean
  isMutationPending?: boolean
  textMode: TextMode
  onSelectChunk: (chunk: ChunkData) => void
  onEditChunk: (chunk: ChunkData) => void
  onToggleChunkStatus: (chunk: ChunkData) => void
  onDeleteChunk: (chunkId: string) => void
  onCheckboxChange: (chunkId: string, checked: boolean) => void
  onPreviewImage: (url: string) => void
}

function ActionButton({
  label,
  tooltip,
  onClick,
  disabled,
  danger = false,
  children,
}: {
  label: string
  tooltip?: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <Tooltip content={tooltip ?? label}>
      <Button
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        onClick={onClick}
        aria-label={label}
        className={cn(
          'text-fg-subtle hover:text-fg',
          danger && 'hover:text-danger-fg',
        )}
      >
        {children}
      </Button>
    </Tooltip>
  )
}

/**
 * One chunk as a card: select, number and position, actions and the
 * retrieval switch; the content (click to inspect and locate it in the
 * source, double-click to edit) with its image; and, ruled off below, the
 * keywords and questions search matches it by.
 */
export const ChunkListRow = ({
  chunk,
  sliceNo,
  pageNo,
  isSlide = false,
  isActive,
  isCreated = false,
  isSelected,
  isLocated = false,
  documentDisabled = false,
  isMutationPending = false,
  textMode,
  onSelectChunk,
  onEditChunk,
  onToggleChunkStatus,
  onDeleteChunk,
  onCheckboxChange,
  onPreviewImage,
}: ChunkListRowProps) => {
  const { t } = useTranslation()
  const chunkType = normalizeChunkType(chunk.doc_type_kwd)
  const expanded = textMode === 'full' || isActive
  const available = chunk.available_int === 1
  // Steps back without fading: a disabled chunk is still there to be read.
  const quiet = !available && !isActive
  const meta = [
    pageNo
      ? t(`knowledge.chunks.list.${isSlide ? 'slideLabel' : 'pageLabel'}`, {
          page: pageNo,
        })
      : null,
    t(`knowledge.chunks.list.type.${chunkType}`),
    t('knowledge.chunks.list.characters', {
      count: countCharacters(chunk.content_with_weight),
    }),
    available ? null : t('knowledge.chunks.list.statusDisabled'),
  ].filter(Boolean)

  return (
    <article
      data-chunk-id={chunk.chunk_id}
      data-active={isActive || undefined}
      data-created={isCreated || undefined}
      className={cn(
        'flex flex-col gap-space-sm rounded-radius-xl border px-space-base py-space-sm transition-[border-color,background-color,box-shadow] duration-(--motion-fast)',
        isActive
          ? 'border-line-focus bg-accent-soft shadow-elevation-low'
          : isSelected
            ? 'border-accent-soft'
            : 'border-line-subtle hover:border-line-strong',
        !isActive && (quiet ? 'bg-sunken' : 'bg-surface'),
        isCreated && 'ring-2 ring-line-focus',
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-space-sm gap-y-space-2xs">
        <Checkbox
          checked={isSelected}
          disabled={isMutationPending}
          aria-label={t('knowledge.chunks.list.selectChunk', { no: sliceNo })}
          onCheckedChange={(checked) =>
            onCheckboxChange(chunk.chunk_id, checked === true)
          }
        />
        <span
          className={cn(
            'font-mono text-xs font-medium',
            quiet ? 'text-fg-muted' : 'text-fg',
          )}
        >
          #{sliceNo}
        </span>
        {isCreated && (
          <output className="text-xs font-medium text-accent-fg">
            {t('knowledge.chunks.list.added')}
          </output>
        )}
        <span className="min-w-0 truncate text-xs text-fg-subtle tabular-nums">
          {meta.join(' · ')}
        </span>
        {isLocated ? (
          <span className="inline-flex h-5 items-center rounded-radius-full border border-accent-soft bg-accent-soft px-space-sm text-xs text-accent-fg">
            {t('knowledge.chunks.list.located')}
          </span>
        ) : null}
        <span className="flex-1" aria-hidden="true" />
        <div className="flex items-center gap-space-2xs">
          <ActionButton
            label={t('knowledge.chunks.list.editChunk')}
            disabled={isMutationPending}
            onClick={() => onEditChunk(chunk)}
          >
            <Edit2 className="size-icon-sm" aria-hidden="true" />
          </ActionButton>
          <ActionButton
            label={t('knowledge.chunks.list.copyId')}
            tooltip={t('knowledge.chunks.list.copyIdTooltip', {
              id: chunk.chunk_id,
            })}
            onClick={() => {
              void copyToClipboard(chunk.chunk_id)
                .then(() => {
                  toast.success(t('knowledge.chunks.list.copySuccess'))
                })
                .catch(() => {
                  toast.error(t('knowledge.chunks.list.copyError'))
                })
            }}
          >
            <Copy className="size-icon-sm" aria-hidden="true" />
          </ActionButton>
          <ActionButton
            label={t('knowledge.chunks.list.deleteChunk')}
            disabled={isMutationPending}
            danger
            onClick={() => onDeleteChunk(chunk.chunk_id)}
          >
            <Trash2 className="size-icon-sm" aria-hidden="true" />
          </ActionButton>
          <Tooltip
            content={t(
              available
                ? 'knowledge.chunks.list.statusEnabled'
                : 'knowledge.chunks.list.statusDisabled',
            )}
          >
            <Switch
              checked={available}
              disabled={isMutationPending || (documentDisabled && !available)}
              size="sm"
              className="ml-space-xs"
              onCheckedChange={() => onToggleChunkStatus(chunk)}
              aria-label={`${t('knowledge.chunks.list.itemLabel', { no: sliceNo })} ${t('knowledge.chunks.list.statusEnabled')}`}
            />
          </Tooltip>
        </div>
      </div>

      <div className="flex min-w-0 items-start gap-space-md">
        {chunk.img_id && (
          <button
            type="button"
            aria-label={t('knowledge.chunks.list.previewImage')}
            className="group/thumb relative w-28 shrink-0 overflow-hidden rounded-radius-md border border-line-subtle bg-sunken outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus"
            onClick={() => onPreviewImage(chunk.img_id)}
          >
            <DocumentImage
              source={{ kind: 'dataset', imageId: chunk.img_id }}
              retryable={false}
              alt={t('knowledge.chunks.list.thumbnailAlt')}
              className={cn(
                'max-h-32 min-h-16 w-full object-cover',
                quiet && 'opacity-60',
              )}
            />
            <span className="absolute right-space-xs bottom-space-xs flex size-5 items-center justify-center rounded-radius-sm bg-surface text-fg-muted shadow-elevation-low">
              <Maximize2 className="size-icon-xs" aria-hidden="true" />
            </span>
          </button>
        )}

        <button
          type="button"
          aria-label={t('knowledge.chunks.list.inspectChunk', { no: sliceNo })}
          aria-pressed={isActive}
          aria-expanded={expanded}
          className={cn(
            'min-w-0 flex-1 cursor-pointer rounded-radius-sm text-left text-sm leading-relaxed outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus',
            quiet ? 'text-fg-muted' : 'text-fg',
          )}
          onClick={() => onSelectChunk(chunk)}
          onDoubleClick={() => {
            if (!isMutationPending) onEditChunk(chunk)
          }}
        >
          <ChunkContent
            html={chunk.content_with_weight}
            clamp={expanded ? undefined : chunkType === 'table' ? 8 : 3}
          />
        </button>
      </div>

      <SearchTerms
        keywords={chunk.important_kwd ?? []}
        questions={chunk.question_kwd ?? []}
      />
    </article>
  )
}

/**
 * What search matches this chunk by, ruled off from the chunk's own text.
 * Each kind has its name in front, outside the values: keywords are short
 * terms and stay chips, questions are sentences and read as lines.
 */
const SearchTerms = ({
  keywords,
  questions,
}: {
  keywords: string[]
  questions: string[]
}) => {
  const { t } = useTranslation()
  if (!keywords.length && !questions.length) return null
  return (
    <dl
      aria-label={t('knowledge.chunks.list.keywordsAndQuestions')}
      className="grid grid-cols-[minmax(3.5rem,auto)_minmax(0,1fr)] gap-x-space-sm gap-y-space-xs border-t border-line-subtle pt-space-sm text-xs leading-5.5"
    >
      {keywords.length ? (
        <>
          <dt className="text-fg-subtle">
            {t('knowledge.chunks.list.keywords')}
          </dt>
          <dd>
            <ul className="flex flex-wrap gap-space-xs">
              {keywords.map((value, index) => (
                <li
                  key={`${index}-${value}`}
                  className="inline-flex h-5.5 max-w-full min-w-0 items-center rounded-radius-full border border-line-subtle bg-sunken px-space-sm text-fg-muted"
                >
                  <span className="truncate" title={value}>
                    {value}
                  </span>
                </li>
              ))}
            </ul>
          </dd>
        </>
      ) : null}
      {questions.length ? (
        <>
          <dt className="text-fg-subtle">
            {t('knowledge.chunks.list.questions')}
          </dt>
          <dd>
            <ul>
              {questions.map((value, index) => (
                <li
                  key={`${index}-${value}`}
                  className="break-words text-fg-muted"
                >
                  {value}
                </li>
              ))}
            </ul>
          </dd>
        </>
      ) : null}
    </dl>
  )
}

const normalizeChunkType = (type?: string) => {
  const normalized = type?.toLowerCase()
  if (normalized === 'image' || normalized === 'table') return normalized
  return 'text'
}

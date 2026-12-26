import { useEffect, useRef, type ReactNode } from 'react'
import { prefersReducedMotion } from '@/themes/appearance'
import { cn } from '@/lib/utils'
import { useTranslation } from 'react-i18next'
import {
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns/page-states'
import { getFileType } from '@/lib/knowledge/preview-resource'
import {
  createSourceLocation,
  getSourcePage,
} from '@/lib/knowledge/source-location'
import type { ChunkData, TextMode } from '../types'
import { ChunkListRow } from './chunk-list-row'
import { ChunkPagination } from './chunk-pagination'

interface ChunkListProps {
  loading: boolean
  error: unknown
  chunks: ChunkData[]
  filteredChunks: ChunkData[]
  created?: { id: string; text: string } | null
  total: number
  page: number
  pageSize: number
  selectedChunk: ChunkData | null
  selectedChunkIds: string[]
  textMode: TextMode
  filterKey?: string
  /** The source panel is showing. */
  sourceVisible?: boolean
  /** The chunk whose place the source panel found and marked. */
  locatedChunkId?: string | null
  /** Footer note, e.g. how many chunks a search matched. */
  summary?: ReactNode
  /** Leaves room under the last card for the floating bulk bar. */
  hasSelection?: boolean
  documentDisabled?: boolean
  isMutationPending?: boolean
  isRefreshing?: boolean
  onRefetch: () => void
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  onSelectChunk: (chunk: ChunkData) => void
  onEditChunk: (chunk: ChunkData) => void
  onToggleChunkStatus: (chunk: ChunkData) => void
  onDeleteChunk: (chunkId: string) => void
  onCheckboxChange: (chunkId: string, checked: boolean) => void
  onPreviewImage: (url: string) => void
}

export const ChunkList = ({
  loading,
  error,
  chunks,
  filteredChunks,
  created,
  total,
  page,
  pageSize,
  selectedChunk,
  selectedChunkIds,
  textMode,
  filterKey,
  sourceVisible = false,
  locatedChunkId = null,
  summary,
  hasSelection = false,
  documentDisabled = false,
  isMutationPending = false,
  isRefreshing = false,
  onRefetch,
  onPageChange,
  onPageSizeChange,
  onSelectChunk,
  onEditChunk,
  onToggleChunkStatus,
  onDeleteChunk,
  onCheckboxChange,
  onPreviewImage,
}: ChunkListProps) => {
  const { t } = useTranslation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const documentId = chunks[0]?.doc_id

  // Mutations update row content in place; only navigation resets reading position.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [page, pageSize, filterKey, documentId])

  const visible = Boolean(
    created &&
    !loading &&
    !error &&
    filteredChunks.some((row) => row.chunk_id === created.id),
  )
  useEffect(() => {
    if (!visible) return
    const panel = scrollRef.current
    const target = panel?.querySelector<HTMLElement>('[data-created]')
    if (!panel || !target) return
    const bounds = panel.getBoundingClientRect()
    const row = target.getBoundingClientRect()
    if (row.top >= bounds.top && row.bottom <= bounds.bottom) return
    const offset =
      row.top - bounds.top - Math.max(0, (panel.clientHeight - row.height) / 2)
    panel.scrollTo({
      top: Math.max(0, panel.scrollTop + offset),
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    })
  }, [created, visible])

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {created && !visible && (
        <output className="mx-space-md mb-space-sm flex min-w-0 gap-space-sm rounded-radius-md bg-accent-soft px-space-md py-space-sm text-sm text-accent-fg">
          <span className="shrink-0">{t('knowledge.chunks.list.added')}</span>
          <span className="truncate">{created.text}</span>
        </output>
      )}
      <div
        ref={scrollRef}
        className={cn(
          'scrollbar-thin min-h-0 flex-1 scrollbar-thumb-line-strong scrollbar-track-transparent overflow-x-hidden overflow-y-auto',
          hasSelection && 'pb-[calc(var(--control-height)+var(--space-xl))]',
        )}
        aria-busy={loading || isRefreshing}
      >
        {loading ? (
          <PageLoadingState
            compact
            title={t('knowledge.chunks.list.loading')}
            description={null}
          />
        ) : error ? (
          <PageErrorState
            compact
            title={t('knowledge.chunks.list.loadError')}
            description={null}
            retryLabel={t('knowledge.chunks.list.retry')}
            onRetry={onRefetch}
          />
        ) : filteredChunks.length === 0 ? (
          <PageEmptyState compact title={t('knowledge.chunks.list.empty')} />
        ) : (
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-space-sm px-space-md pb-space-md">
            {filteredChunks.map((chunk) => {
              const isSelected = selectedChunkIds.includes(chunk.chunk_id)
              const indexInPage = chunks.indexOf(chunk)
              const sliceNo =
                (page - 1) * pageSize + (indexInPage >= 0 ? indexInPage : 0) + 1
              const fileType = getFileType(chunk.docnm_kwd)
              const pageNo = getSourcePage(
                createSourceLocation({
                  id: chunk.chunk_id,
                  positions: chunk.positions,
                }),
                fileType,
              )
              const isActive = selectedChunk?.chunk_id === chunk.chunk_id

              return (
                <ChunkListRow
                  key={chunk.chunk_id}
                  chunk={chunk}
                  sliceNo={sliceNo}
                  pageNo={pageNo}
                  isSlide={fileType === 'pptx'}
                  isActive={isActive}
                  isCreated={created?.id === chunk.chunk_id}
                  isSelected={isSelected}
                  isLocated={
                    isActive &&
                    sourceVisible &&
                    locatedChunkId === chunk.chunk_id
                  }
                  documentDisabled={documentDisabled}
                  isMutationPending={isMutationPending}
                  textMode={textMode}
                  onSelectChunk={onSelectChunk}
                  onEditChunk={onEditChunk}
                  onToggleChunkStatus={onToggleChunkStatus}
                  onDeleteChunk={onDeleteChunk}
                  onCheckboxChange={onCheckboxChange}
                  onPreviewImage={onPreviewImage}
                />
              )
            })}
          </div>
        )}
      </div>

      {total > 0 && (
        <ChunkPagination
          summary={summary}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      )}
    </div>
  )
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { toast } from '@/lib/toast'
import type { ChunkData } from '../types'
import type { ChunkPanelLayout } from './use-chunk-panel-layout'
import type { DocumentChunksController } from './use-document-chunks-controller'

type Step = 1 | -1

/** Gives the keyboard back to the row whose editor just closed. */
function focusRow(chunkId: string | undefined, opener: HTMLElement | null) {
  const row = [
    ...document.querySelectorAll<HTMLElement>('article[data-chunk-id]'),
  ].find((element) => element.dataset.chunkId === chunkId)
  const target = row?.contains(opener)
    ? opener
    : row?.querySelector<HTMLElement>('button[aria-pressed]')
  target?.focus()
}

/**
 * What surrounds the chunk form: where the editor stands, the way to the
 * chunks before and after it, and the question before unsaved edits are lost.
 */
export function useChunkEditor(
  { list, editForm, pending, ...actions }: DocumentChunksController,
  panel: Pick<ChunkPanelLayout, 'canSplit' | 'isPanelOpen'>,
) {
  const { t } = useTranslation()
  const { handleStartEdit, handleEditChunk } = actions
  const { isEditMode: editing, reset } = editForm
  const chunkId = editForm.selectedChunk?.chunk_id

  // Opened beside the source, the editor covers the list and stays there even
  // if the source is closed meanwhile; it only becomes a sheet when narrow.
  const [opened, setOpened] = useState({ editing: false, docks: false })
  if (opened.editing !== editing)
    setOpened({ editing, docks: panel.canSplit && panel.isPanelOpen })
  const docked = editing && opened.docks && panel.canSplit

  const rows = list.filteredChunks
  const index = rows.findIndex((row) => row.chunk_id === chunkId)
  const has = (step: Step) =>
    index >= 0 &&
    (Boolean(rows[index + step]) ||
      (step > 0 ? list.page * list.pageSize < list.total : list.page > 1))
  const [turning, setTurning] = useState(false)
  /** Resolves to false when the other chunk could not be opened. */
  const move = async (step: Step) => {
    const row = rows[index + step]
    if (row) return handleStartEdit(row)
    // Saved, a search result may be one no longer. The next one has moved up
    // to its place by now, from the page after this.
    const page = step > 0 && list.readCurrentPage()
    if (page && page[index] && !page.some((row) => row.chunk_id === chunkId))
      return handleStartEdit(page[index] as ChunkData)
    setTurning(true)
    try {
      // The page turns together with the chunk, so the list never misses it.
      const next = await list.readPage(list.page + step)
      const first = step > 0 ? next[0] : next.at(-1)
      if (!first || !(await handleStartEdit(first))) return false
      list.setPage(list.page + step)
      return true
    } catch {
      toast.error(t('knowledge.chunks.list.loadError'))
      return false
    } finally {
      setTurning(false)
    }
  }

  const busy = editing && (pending.save || pending.loadEdit || turning)
  // What is left for a chunk on another page was saved or given up before.
  const dirty = editForm.isDirty && !turning
  const [held, setHeld] = useState<(() => void) | null>(null)
  if (held && !dirty) setHeld(null)
  const leaving = useLeaveGuard(dirty)
  const request = (action: () => void) => {
    if (busy) return
    if (dirty) setHeld(() => action)
    else action()
  }

  const opener = useRef<HTMLElement | null>(null)
  const edited = useRef<string>(undefined)
  useLayoutEffect(() => {
    if (editing) edited.current = chunkId
  }, [chunkId, editing])
  useEffect(() => {
    if (!editing) return
    return () => focusRow(edited.current, opener.current)
  }, [editing])

  const number = list.chunks.findIndex((row) => row.chunk_id === chunkId) + 1
  return {
    editing,
    docked,
    dirty,
    busy,
    /** The number the chunk carries in the list. */
    number: number ? (list.page - 1) * list.pageSize + number : undefined,
    edit: (chunk: ChunkData) => {
      opener.current = document.activeElement as HTMLElement | null
      void handleStartEdit(chunk)
    },
    close: () => request(reset),
    save: () => void handleEditChunk(),
    previous: has(-1) ? () => request(() => void move(-1)) : undefined,
    next: has(1) ? () => request(() => void move(1)) : undefined,
    saveNext: has(1)
      ? () =>
          void handleEditChunk(async () => {
            if (!(await move(1))) reset()
          })
      : undefined,
    discard: {
      open: Boolean(held) || leaving.held,
      cancel: () => {
        setHeld(null)
        leaving.stay()
      },
      confirm: () => {
        setHeld(null)
        if (leaving.held) leaving.leave()
        else held?.()
      },
    },
  }
}

export type ChunkEditor = ReturnType<typeof useChunkEditor>

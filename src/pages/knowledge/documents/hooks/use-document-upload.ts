import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { agentAPI } from '@/api/agent'
import { useDocumentParserActor } from '@/hooks/use-document-parser-actor'
import { documentParserPipelineKeys } from '@/hooks/use-document-parser-pipelines'
import { prefersLessData, whenSettled } from '@/lib/idle'
import type { KnowledgeBase } from '@/types/api'
import { preloadUploads } from '../../uploads/load'
import {
  checkFiles,
  readDrop,
  type RejectedFile,
} from '../../uploads/upload-rules'
import { pendingFiles, startUploads } from '../../uploads/upload-store'
import { usePageDrop } from '../../uploads/use-page-drop'
import {
  acceptsTsv,
  isTableFile,
  needsTableLookup,
  pipelineTableUpload,
  type TableUpload,
} from '../table-upload-config'

export interface UploadSelection {
  files: File[]
  rejected: RejectedFile[]
}

const NOTHING: UploadSelection = { files: [], rejected: [] }

function useTableUpload(
  datasetId: string | undefined,
  base: KnowledgeBase | null,
  actorKey: number,
): TableUpload {
  const id = base?.pipeline_id || ''
  const tenant = base?.tenant_id ?? ''
  const detail = useQuery({
    queryKey: [
      ...documentParserPipelineKeys.scope(actorKey, datasetId ?? '', tenant),
      'parameters',
      id,
    ],
    enabled: Boolean(datasetId && tenant && id && base?.id === datasetId),
    retry: false,
    queryFn: async () => {
      if (!/^[0-9a-f]{32}$/.test(id)) throw new Error('Invalid pipeline ID')
      const canvas = await agentAPI.fetchAgent(id)
      if (
        canvas.id !== id ||
        (canvas.tenant_id ?? canvas.user_id) !== tenant ||
        canvas.canvas_category !== 'dataflow_canvas'
      )
        throw new Error('Unexpected dataset pipeline')
      return canvas.dsl
    },
    select: (dsl) => pipelineTableUpload(dsl, base?.parser_config),
  })
  if (!base || base.id !== datasetId) return { kind: 'loading' }
  if (!id) return { kind: base.parser_id === 'table' ? 'builtin' : 'none' }
  if (detail.isError)
    return { kind: 'error', retry: () => void detail.refetch() }
  return detail.data ?? { kind: 'loading' }
}

/**
 * The ways files enter the documents page: the upload dialog, and a drop
 * anywhere on the page. Dropped files start uploading at once; spreadsheets
 * for a table base pass through the dialog, which asks for column roles.
 */
export function useDocumentUpload(
  datasetId: string | undefined,
  knowledgeBase: KnowledgeBase | null,
  setOpen: (open: boolean) => void,
) {
  const actor = useDocumentParserActor()
  const table = useTableUpload(datasetId, knowledgeBase, actor.key)
  // A newly bound graph must not inherit a previous file's draft roles.
  const scope = [
    datasetId,
    actor.key,
    knowledgeBase?.tenant_id,
    knowledgeBase?.pipeline_id,
  ].join(':')
  const [dropped, setSelection] = useState<
    UploadSelection & { scope?: string; actorKey?: number }
  >(NOTHING)
  const selection =
    dropped.actorKey === actor.key &&
    (!dropped.scope || dropped.scope === scope)
      ? dropped
      : NOTHING

  useEffect(
    () => (prefersLessData() ? undefined : whenSettled(preloadUploads)),
    [],
  )

  const openUpload = useCallback(() => {
    setSelection(NOTHING)
    setOpen(true)
  }, [setOpen])

  const closeUpload = useCallback(() => {
    setOpen(false)
    setSelection(NOTHING)
  }, [setOpen])

  const dragged = usePageDrop((transfer) => {
    if (!datasetId) return
    void readDrop(transfer).then((drop) => {
      if (!actor.isCurrent()) return
      const checked = checkFiles(
        drop.files,
        [],
        pendingFiles(datasetId),
        acceptsTsv(table),
      )
      const files = checked.accepted
      const rejected = [...drop.rejected, ...checked.rejected]
      const asksForRoles =
        !knowledgeBase ||
        files.some(
          (file) => isTableFile(file, table) || needsTableLookup(file, table),
        )
      if (files.length && asksForRoles) {
        setSelection({
          files,
          rejected,
          actorKey: actor.key,
          scope: knowledgeBase ? scope : undefined,
        })
        setOpen(true)
      } else
        startUploads(
          datasetId,
          files.map((file) => ({ file })),
          { rejected },
        )
    })
  })

  const dragging = dragged > 0
  useEffect(() => {
    if (dragging) preloadUploads()
  }, [dragging])

  return {
    dragged,
    selection,
    openUpload,
    closeUpload,
    table,
    scope,
  }
}

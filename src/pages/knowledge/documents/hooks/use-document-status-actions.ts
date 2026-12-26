import { useCallback, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import {
  captureDocumentStatusRequest,
  type DocumentEnableStatus,
} from '@/api/knowledge-document-status'
import {
  useChangeDocumentStatus,
  usePendingDocumentStatuses,
} from '@/hooks/use-document-request'
import { toast } from '@/lib/toast'
import type { Document } from '@/types/api'
import { getDocumentStatusOutcome } from '../utils/status-result'

export function useDocumentStatusActions(
  datasetId: string | undefined,
  onBulkStatus?: (succeededIds: string[]) => void,
) {
  const { t } = useTranslation()
  const { changeStatus } = useChangeDocumentStatus()
  const pendingStatuses = usePendingDocumentStatuses(datasetId)
  // Documents with a change on its way. Only they refuse another one.
  const ownerRef = useRef({ active: false, busy: new Set<string>() })
  useLayoutEffect(() => {
    const owner = { active: true, busy: new Set<string>() }
    ownerRef.current = owner
    return () => {
      owner.active = false
    }
  }, [datasetId])

  /** Whether every one of the documents was changed. */
  const change = useCallback(
    async (
      docIds: string[],
      status: DocumentEnableStatus,
      single?: Document,
    ): Promise<boolean> => {
      const owner = ownerRef.current
      if (!owner.active || docIds.some((id) => owner.busy.has(id))) return false
      let response: unknown
      let accepted = false
      const request = {
        datasetId: datasetId ?? '',
        docIds: [...new Set(docIds)],
        status,
      }
      for (const id of request.docIds) owner.busy.add(id)
      try {
        const captured = captureDocumentStatusRequest(
          request.datasetId,
          request.docIds,
          status,
        )
        response = await changeStatus(captured)
        accepted = true
      } catch (error) {
        if (
          error instanceof APIError &&
          (error.status === 403 || error.code === '109')
        ) {
          if (owner.active) toast.error(t('common.errors.forbidden'))
          return false
        }
        response =
          error instanceof APIError &&
          error.status === 200 &&
          error.code === '500'
            ? error.details
            : undefined
      } finally {
        for (const id of request.docIds) owner.busy.delete(id)
      }
      if (!owner.active) return false
      const outcome = getDocumentStatusOutcome(request, response, accepted)
      const prefix = 'knowledge.documents.toasts.'
      if (!single) {
        const operation = status === 1 ? 'bulkEnable' : 'bulkDisable'
        if (outcome.complete) {
          toast.success(
            t(`${prefix}${operation}Success`, {
              count: outcome.succeededIds.length,
            }),
          )
        } else {
          toast.warning(
            t(`${prefix}${operation}Partial`, {
              successCount: outcome.succeededIds.length,
              errorCount: outcome.failedIds.length,
            }),
          )
        }
        onBulkStatus?.(outcome.succeededIds)
      } else if (outcome.complete) {
        toast.success(
          t(
            `${prefix}${status === 1 ? 'documentEnabled' : 'documentDisabled'}`,
          ),
        )
      } else {
        const key = `${prefix}${status === 1 ? 'enableFailed' : 'disableFailed'}`
        toast.error(t(key, { name: single.name }), {
          id: `document-status:${single.id}`,
        })
      }
      return outcome.complete
    },
    [datasetId, changeStatus, onBulkStatus, t],
  )

  return {
    handleToggleStatus: useCallback(
      (doc: Document) => change([doc.id], doc.status === '1' ? 0 : 1, doc),
      [change],
    ),
    handleBulkEnable: useCallback((ids: string[]) => change(ids, 1), [change]),
    handleBulkDisable: useCallback((ids: string[]) => change(ids, 0), [change]),
    /** Documents being switched, with the state they are switched to. */
    pendingStatuses,
  }
}

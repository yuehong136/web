/**
 * Files on their way into knowledge bases. The queue belongs to the visit, not
 * to a dialog or page: closing either leaves it running. It lives in memory
 * only and ends with the signed-in identity it was started by.
 */
import { createStore } from 'zustand/vanilla'
import { APIError } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { documentKeys } from '@/hooks/use-document-request'
import { knowledgeKeys } from '@/hooks/use-knowledge-request'
import i18n from '@/locales/i18n'
import { getMutationErrorNotice } from '@/lib/mutation-error-feedback'
import { queryClient } from '@/lib/query-client'
import { sameRequestIdentity } from '@/lib/request-identity'
import { createTabGuard } from '@/lib/tab-guard'
import { toast } from '@/lib/toast'
import { useAuthStore } from '@/stores/auth'
import { confirmUpload } from './confirm-upload'
import type { RejectedFile } from './upload-rules'

export type UploadStatus =
  'queued' | 'uploading' | 'done' | 'failed' | 'cancelled'

export interface UploadItem {
  readonly id: string
  readonly datasetId: string
  readonly file: File
  /** Column roles of a spreadsheet, for its own request only. */
  readonly parserConfig?: Record<string, unknown>
  /** Start parsing once the file has arrived. */
  readonly parse: boolean
  status: UploadStatus
  /** Percent sent. 100 means the service is still storing the file. */
  progress: number
  errorKey?: string
  documentId?: string
  /** The document exists, but its parse did not start. */
  parseFailed?: boolean
}

export interface UploadRejection extends RejectedFile {
  readonly datasetId: string
}

export interface UploadState {
  items: readonly UploadItem[]
  rejected: readonly UploadRejection[]
}

/** Browsers send about six requests to a host; the page needs some of them. */
const CONCURRENCY = 3
/** Files that arrive together refresh the document list once. */
const REFRESH_DELAY_MS = 400

export const uploadStore = createStore<UploadState>(() => ({
  items: [],
  rejected: [],
}))

const requests = new Map<string, AbortController>()
const refreshes = new Map<string, ReturnType<typeof setTimeout>>()
let nextId = 0

export const isPending = ({ status }: UploadItem) =>
  status === 'queued' || status === 'uploading'

/** A knowledge base's files that have not arrived yet. */
export const pendingFiles = (datasetId: string) =>
  uploadStore
    .getState()
    .items.filter((item) => item.datasetId === datasetId && isPending(item))
    .map((item) => item.file)

const find = (id: string) =>
  uploadStore.getState().items.find((item) => item.id === id)

function patch(id: string, change: Partial<UploadItem>) {
  uploadStore.setState(({ items }) => ({
    items: items.map((item) =>
      item.id === id ? { ...item, ...change } : item,
    ),
  }))
}

function refreshDocuments(datasetId: string) {
  clearTimeout(refreshes.get(datasetId))
  refreshes.set(
    datasetId,
    setTimeout(() => {
      refreshes.delete(datasetId)
      for (const queryKey of [
        documentKeys.datasetLists(datasetId),
        documentKeys.filter(datasetId),
        knowledgeKeys.detail(datasetId),
        knowledgeKeys.lists(),
      ])
        void queryClient.invalidateQueries({ queryKey })
    }, REFRESH_DELAY_MS),
  )
}

/** Fixed product wording only: a remote message may hold anything. */
function errorKeyOf(error: unknown): string {
  if (error instanceof APIError) {
    if (error.status === 413) return 'knowledge.uploads.errors.tooLarge'
    if (error.code === '109') return 'common.errors.forbidden'
    if (error.status === 200) return 'knowledge.uploads.errors.refused'
  }
  return (
    getMutationErrorNotice(error)?.messageKey ??
    'knowledge.uploads.errors.failed'
  )
}

async function startParsing(id: string, signal: AbortSignal) {
  const item = find(id)
  if (!item?.documentId) return
  patch(id, { parseFailed: false })
  try {
    await knowledgeAPI.document.parse(item.datasetId, [item.documentId])
  } catch {
    if (!signal.aborted) patch(id, { parseFailed: true })
  }
}

async function send(item: UploadItem) {
  const { id, datasetId, file, parserConfig, parse } = item
  const request = new AbortController()
  const { signal } = request
  requests.set(id, request)
  patch(id, { status: 'uploading', progress: 0, errorKey: undefined })
  try {
    const response = await knowledgeAPI.document.uploadFile(datasetId, file, {
      parser_config: parserConfig,
      signal,
      onProgress: (progress) => {
        if (!signal.aborted && find(id)?.progress !== progress)
          patch(id, { progress })
      },
    })
    if (signal.aborted) return
    const document = confirmUpload(file, datasetId, response)
    if (document) {
      patch(id, { status: 'done', progress: 100, documentId: document.id })
      pump()
      if (parse) await startParsing(id, signal)
    } else
      patch(id, {
        status: 'failed',
        errorKey: 'knowledge.uploads.errors.unconfirmed',
      })
  } catch (error) {
    if (!signal.aborted)
      patch(id, { status: 'failed', errorKey: errorKeyOf(error) })
  } finally {
    if (requests.get(id) === request) {
      requests.delete(id)
      refreshDocuments(datasetId)
      pump()
      reportFinished(datasetId)
    }
  }
}

/** Starts as many queued files as there are free places, in order. */
function pump() {
  const { items } = uploadStore.getState()
  const free =
    CONCURRENCY - items.filter((item) => item.status === 'uploading').length
  for (const item of items
    .filter(({ status }) => status === 'queued')
    .slice(0, Math.max(0, free)))
    void send(item)
}

export function startUploads(
  datasetId: string,
  files: readonly {
    file: File
    parserConfig?: Record<string, unknown>
  }[],
  {
    parse = true,
    rejected = [],
  }: { parse?: boolean; rejected?: readonly RejectedFile[] } = {},
) {
  uploadStore.setState((state) => ({
    items: [
      ...state.items,
      ...files.map(({ file, parserConfig }) => ({
        id: `upload-${++nextId}`,
        datasetId,
        file,
        parserConfig,
        parse,
        status: 'queued' as const,
        progress: 0,
      })),
    ],
    rejected: [
      ...state.rejected,
      ...rejected.map((file) => ({ ...file, datasetId })),
    ],
  }))
  pump()
}

export function cancelUpload(id: string) {
  const item = find(id)
  if (!item || !isPending(item)) return
  patch(id, { status: 'cancelled' })
  const request = requests.get(id)
  requests.delete(id)
  request?.abort()
  // The service may have stored the file before the request ended.
  if (request) refreshDocuments(item.datasetId)
  pump()
}

/** Sends a file again, or only its parse request when the file is there. */
export function retryUpload(id: string) {
  const item = find(id)
  if (!item) return
  if (item.status === 'done') {
    if (!item.parseFailed || requests.has(id)) return
    const request = new AbortController()
    requests.set(id, request)
    void startParsing(id, request.signal).finally(() => {
      if (requests.get(id) !== request) return
      requests.delete(id)
      refreshDocuments(item.datasetId)
    })
  } else if (!isPending(item)) {
    patch(id, { status: 'queued', progress: 0, errorKey: undefined })
    pump()
  }
}

/** Takes a knowledge base's finished and left-out files off the list. */
export function dismissUploads(datasetId: string) {
  uploadStore.setState(({ items, rejected }) => ({
    items: items.filter(
      (item) => item.datasetId !== datasetId || isPending(item),
    ),
    rejected: rejected.filter((file) => file.datasetId !== datasetId),
  }))
}

// ---------------------------------------------------------------------------
// The dock tells how uploads ended. Without one on screen a toast does.

const watched = new Map<string, number>()

export function watchUploads(datasetId: string): () => void {
  watched.set(datasetId, (watched.get(datasetId) ?? 0) + 1)
  return () => {
    const left = (watched.get(datasetId) ?? 1) - 1
    if (left) watched.set(datasetId, left)
    else watched.delete(datasetId)
  }
}

function reportFinished(datasetId: string) {
  if (watched.has(datasetId)) return
  const state = uploadStore.getState()
  const items = state.items.filter((item) => item.datasetId === datasetId)
  if (items.some((item) => isPending(item) || requests.has(item.id))) return
  const id = `uploads:${datasetId}`
  const failed = items.filter((item) => item.status === 'failed').length
  const unparsed = items.filter((item) => item.parseFailed).length
  const done = items.filter((item) => item.status === 'done').length
  if (failed)
    toast.error(i18n.t('knowledge.uploads.toasts.failed', { count: failed }), {
      id,
    })
  else if (unparsed)
    toast.error(
      i18n.t('knowledge.uploads.toasts.parseFailed', { count: unparsed }),
      { id },
    )
  else if (done) {
    toast.success(i18n.t('knowledge.uploads.toasts.done', { count: done }), {
      id,
    })
    // Files that were left out wait to be read about.
    if (!state.rejected.some((file) => file.datasetId === datasetId))
      dismissUploads(datasetId)
  }
}

// ---------------------------------------------------------------------------
// Whose files these are, and what closing the tab would lose.

export function clearUploads() {
  const running = [...requests.values()]
  requests.clear()
  refreshes.forEach(clearTimeout)
  refreshes.clear()
  uploadStore.setState({ items: [], rejected: [] })
  running.forEach((request) => request.abort())
}

useAuthStore.subscribe((state, previous) => {
  if (!sameRequestIdentity(state, previous)) clearUploads()
})

const askBeforeClosing = createTabGuard()

uploadStore.subscribe(({ items }) => askBeforeClosing(items.some(isPending)))

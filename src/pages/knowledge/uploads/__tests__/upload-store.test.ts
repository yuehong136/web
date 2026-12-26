import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { documentKeys } from '@/hooks/use-document-request'
import { queryClient } from '@/lib/query-client'
import { useAuthStore } from '@/stores/auth'
import {
  cancelUpload,
  clearUploads,
  dismissUploads,
  pendingFiles,
  retryUpload,
  startUploads,
  uploadStore,
  watchUploads,
} from '../upload-store'

interface Request {
  datasetId: string
  file: File
  parserConfig?: unknown
  signal: AbortSignal
  progress: (percent: number) => void
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
}
const mocks = vi.hoisted(() => ({
  uploadFile: vi.fn(),
  parse: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: {
    document: { uploadFile: mocks.uploadFile, parse: mocks.parse },
  },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error },
}))

let requests: Request[]
let stopWatching: () => void
const files = (...names: string[]) =>
  names.map((name) => ({ file: new File(['bytes'], name) }))
const items = () => uploadStore.getState().items
const statuses = () => items().map((item) => item.status)
const flush = () => vi.advanceTimersByTimeAsync(0)
async function store(request: Request, id = `doc-${request.file.name}`) {
  request.resolve([
    { id, name: request.file.name, dataset_id: request.datasetId },
  ])
  await flush()
}

beforeEach(() => {
  vi.useFakeTimers()
  requests = []
  Object.values(mocks).forEach((mock) => mock.mockReset())
  mocks.parse.mockResolvedValue(undefined)
  mocks.uploadFile.mockImplementation(
    (datasetId, file, { parser_config, signal, onProgress }) =>
      new Promise((resolve, reject) =>
        requests.push({
          datasetId,
          file,
          parserConfig: parser_config,
          signal,
          progress: onProgress,
          resolve,
          reject,
        }),
      ),
  )
  stopWatching = watchUploads('kb')
})
afterEach(() => {
  clearUploads()
  stopWatching()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('upload queue', () => {
  it('sends one file per request, three at a time, in order', async () => {
    startUploads('kb', files('1.txt', '2.txt', '3.txt', '4.txt', '5.txt'))
    expect(requests.map(({ file }) => file.name)).toEqual([
      '1.txt',
      '2.txt',
      '3.txt',
    ])
    expect(statuses()).toEqual([
      'uploading',
      'uploading',
      'uploading',
      'queued',
      'queued',
    ])
    await store(requests[1])
    expect(requests.map(({ file }) => file.name).at(-1)).toBe('4.txt')
    requests[0].reject(new APIError(500, '500', 'private'))
    await flush()
    expect(requests).toHaveLength(5)
    // The place limit is shared by every knowledge base.
    startUploads('other', files('6.txt'))
    expect(requests).toHaveLength(5)
  })

  it('shows each file its own percentage and starts parsing only what arrived', async () => {
    startUploads('kb', [
      ...files('a.txt'),
      { ...files('b.csv')[0], parserConfig: { table_column_mode: 'manual' } },
    ])
    expect(requests.map(({ parserConfig }) => parserConfig)).toEqual([
      undefined,
      { table_column_mode: 'manual' },
    ])
    requests[0].progress(40)
    requests[1].progress(75)
    expect(items().map(({ progress }) => progress)).toEqual([40, 75])
    await store(requests[0], 'doc-a')
    expect(items()[0]).toMatchObject({ status: 'done', documentId: 'doc-a' })
    expect(mocks.parse).toHaveBeenCalledExactlyOnceWith('kb', ['doc-a'])
    // A success without proof is not one.
    requests[1].resolve([{ id: 'x', name: 'b.csv', dataset_id: 'other' }])
    await flush()
    expect(items()[1]).toMatchObject({
      status: 'failed',
      errorKey: 'knowledge.uploads.errors.unconfirmed',
    })
    expect(mocks.parse).toHaveBeenCalledOnce()
  })

  it('does not parse when that was switched off', async () => {
    startUploads('kb', files('a.txt'), { parse: false })
    await store(requests[0])
    expect(statuses()).toEqual(['done'])
    expect(mocks.parse).not.toHaveBeenCalled()
  })

  it('cancels one file, gives its place to the next, and ignores what still comes in', async () => {
    startUploads('kb', files('1.txt', '2.txt', '3.txt', '4.txt'))
    const [first] = items()
    cancelUpload(first.id)
    expect(requests[0].signal.aborted).toBe(true)
    expect(statuses()).toEqual([
      'cancelled',
      'uploading',
      'uploading',
      'uploading',
    ])
    requests[0].progress(90)
    await store(requests[0])
    expect(items()[0]).toMatchObject({ status: 'cancelled', progress: 0 })
    expect(mocks.parse).not.toHaveBeenCalled()
    retryUpload(first.id)
    expect(statuses()[0]).toBe('queued')
    await store(requests[1])
    expect(requests.at(-1)!.file).toBe(first.file)
  })

  it('sends a failed file again with its own roles, and only its parse when the file is there', async () => {
    const parserConfig = { table_column_roles: { a: 'both' } }
    startUploads('kb', [{ ...files('a.csv')[0], parserConfig }])
    requests[0].reject(new APIError(200, '102', 'secret-token'))
    await flush()
    expect(items()[0]).toMatchObject({
      status: 'failed',
      errorKey: 'knowledge.uploads.errors.refused',
    })
    expect(JSON.stringify(items())).not.toContain('secret-token')
    retryUpload(items()[0].id)
    expect(requests[1]).toMatchObject({
      file: requests[0].file,
      parserConfig,
    })
    mocks.parse.mockRejectedValueOnce(new Error('private'))
    await store(requests[1], 'doc-a')
    expect(items()[0]).toMatchObject({ status: 'done', parseFailed: true })
    retryUpload(items()[0].id)
    await flush()
    expect(requests).toHaveLength(2)
    expect(mocks.parse).toHaveBeenCalledTimes(2)
    expect(items()[0]).toMatchObject({ status: 'done', parseFailed: false })
  })

  it('refreshes the list once for files that arrive together', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    startUploads('kb', files('1.txt', '2.txt', '3.txt'))
    for (const request of requests) await store(request)
    expect(invalidate).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    const lists = invalidate.mock.calls.filter(
      ([filters]) =>
        JSON.stringify(filters?.queryKey) ===
        JSON.stringify(documentKeys.datasetLists('kb')),
    )
    expect(lists).toHaveLength(1)
  })

  it('keeps knowledge bases apart when one is tidied up', async () => {
    startUploads('kb', files('1.txt', '2.txt'), {
      rejected: [{ name: 'a.exe', reason: 'type' }],
    })
    startUploads('other', files('3.txt'))
    await store(requests[0])
    expect(pendingFiles('kb').map(({ name }) => name)).toEqual(['2.txt'])
    dismissUploads('kb')
    expect(items().map(({ file }) => file.name)).toEqual(['2.txt', '3.txt'])
    expect(uploadStore.getState().rejected).toEqual([])
  })

  it('says how it ended only where no dock shows it', async () => {
    startUploads('kb', files('1.txt'))
    await store(requests[0])
    expect(mocks.success).not.toHaveBeenCalled()
    startUploads('other', files('2.txt', '3.txt'))
    await store(requests[1])
    expect(mocks.success).not.toHaveBeenCalled()
    await store(requests[2])
    expect(mocks.success).toHaveBeenCalledOnce()
    expect(items().some(({ datasetId }) => datasetId === 'other')).toBe(false)
    startUploads('other', files('4.txt'))
    requests[3].reject(new APIError(500, '500', 'private'))
    await flush()
    expect(mocks.error).toHaveBeenCalledOnce()
    expect(JSON.stringify(mocks.error.mock.calls)).not.toContain('private')
    // What went wrong waits for whoever comes back to look.
    expect(statuses()).toContain('failed')
  })

  it('ends with the identity that started it', async () => {
    const { user } = useAuthStore.getState()
    startUploads('kb', files('1.txt', '2.txt', '3.txt', '4.txt'))
    useAuthStore.setState({ token: 'someone-else' })
    expect(items()).toEqual([])
    expect(requests.every(({ signal }) => signal.aborted)).toBe(true)
    await store(requests[0])
    expect(requests).toHaveLength(3)
    expect(items()).toEqual([])
    expect(mocks.parse).not.toHaveBeenCalled()
    useAuthStore.setState({ token: null, user })
  })

  it('asks before the tab closes only while files are on their way', async () => {
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(closing()).toBe(false)
    startUploads('kb', files('1.txt'))
    expect(closing()).toBe(true)
    // A desktop window has no such question and would just not close.
    document.documentElement.dataset.clientRuntime = 'desktop'
    expect(closing()).toBe(false)
    delete document.documentElement.dataset.clientRuntime
    await store(requests[0])
    expect(closing()).toBe(false)
  })
})

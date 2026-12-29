import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  categorizePreviewFailure,
  type PreviewErrorCategory,
} from '../preview-error'
import {
  assertNonEmptyBlob,
  assertPreviewResponse,
  getPreviewErrorCategory,
  PreviewResourceErrorResult,
} from '../preview-resource'
import { APIError } from '@/api/client-types'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'text/html' } })

const caught = async (run: () => unknown): Promise<unknown> => {
  try {
    await run()
  } catch (error) {
    return error
  }
  throw new Error('expected the call to fail')
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('preview failure categories', () => {
  it.each<[string, Response, PreviewErrorCategory, string]>([
    [
      'a missing or inaccessible document',
      json({ code: 102, message: 'document not found', data: null }, 404),
      'not-found',
      'document not found',
    ],
    [
      'a download without permission',
      json(
        {
          code: 109,
          message: 'No download permission. Please contact your administrator.',
          data: null,
        },
        403,
      ),
      'forbidden',
      'No download permission',
    ],
    [
      'an expired session',
      json({ code: 401, message: 'Unauthorized', data: null }, 401),
      'session-expired',
      'Unauthorized',
    ],
    [
      'an invalid request',
      json(
        { code: 101, message: 'Invalid document request.', data: null },
        422,
      ),
      'unavailable',
      'Invalid document request',
    ],
    [
      'a login page served instead of the file',
      html('<p>Sign in to continue</p>'),
      'session-expired',
      'Sign in to continue',
    ],
    [
      'a forbidden status',
      json({ detail: 'Blocked by gateway policy' }, 403),
      'forbidden',
      'Blocked by gateway policy',
    ],
    [
      'a storage failure',
      json(
        { code: 500, message: 'Document could not be read.', data: null },
        500,
      ),
      'unavailable',
      'Document could not be read',
    ],
    [
      'a retired success envelope',
      json({ retcode: 109, retmsg: 'Retired error' }),
      'unavailable',
      'Retired error',
    ],
    [
      'a gateway error page',
      html('<p>Bad gateway</p>', 502),
      'unavailable',
      'Bad gateway',
    ],
  ])(
    'classifies %s without keeping backend text',
    async (_, response, category, backendText) => {
      const error = await caught(() => assertPreviewResponse(response))

      expect(error).toBeInstanceOf(PreviewResourceErrorResult)
      expect(getPreviewErrorCategory(error)).toBe(category)
      expect((error as Error).message).not.toContain(backendText)
      expect(JSON.stringify(error)).not.toContain(backendText)
    },
  )

  it('uses HTTP status without parsing conflicting response fields', async () => {
    const response = json({ code: 109, retcode: 401 }, 404)
    const error = await caught(() => assertPreviewResponse(response))

    expect(getPreviewErrorCategory(error)).toBe('not-found')
    expect(response.bodyUsed).toBe(false)
    expect(categorizePreviewFailure(500)).toBe('unavailable')
    expect(categorizePreviewFailure()).toBe('unavailable')
  })

  it('treats an empty file as unsupported', async () => {
    const error = await caught(() => assertNonEmptyBlob(new Blob()))

    expect(getPreviewErrorCategory(error)).toBe('unsupported')
  })

  it('treats network failures and unknown errors as unavailable', () => {
    expect(getPreviewErrorCategory(new TypeError('Failed to fetch'))).toBe(
      'unavailable',
    )
    expect(getPreviewErrorCategory('boom')).toBe('unavailable')
  })

  it('lets file responses through', async () => {
    await expect(
      assertPreviewResponse(
        new Response('%PDF-1.7', {
          headers: { 'content-type': 'application/pdf' },
        }),
      ),
    ).resolves.toBeUndefined()
  })
})

describe('document download', () => {
  // 下载走 REST 文件端点（knowledgeAPI.document.download），失败以 HTTP 状态表达
  it.each<[number, PreviewErrorCategory]>([
    [401, 'session-expired'],
    [403, 'forbidden'],
    [404, 'not-found'],
    [500, 'unavailable'],
  ])(
    'classifies a %i download failure without its backend text',
    (status, category) => {
      const error = new APIError(status, 'ERR', 'No download permission.')
      expect(getPreviewErrorCategory(error)).toBe(category)
    },
  )
})

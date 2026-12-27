import { afterEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { conversationAPI } from '@/api/conversation'
import { conversationFailure } from '../conversation-failure'

afterEach(() => vi.unstubAllGlobals())

/** What a page gets to see when the service answers like this. */
const failureOf = async (status: number, body: object) => {
  vi.stubGlobal('fetch', async () => Response.json(body, { status }))
  const error: unknown = await conversationAPI
    .getConversationDetail('app', 'one')
    .catch((reason: unknown) => reason)
  expect(error).toBeInstanceOf(APIError)
  return conversationFailure(error)
}

it.each([
  ['a session that is not there', 102, 'session not found'],
  ['a legacy session that is not there', 102, 'Session not found!'],
  ['a forbidden conversation', 109, 'no authorization'],
  ['an app that is not there', 102, 'chat not found'],
  ['an app of somebody else', 109, 'No authorization.'],
])('takes %s for missing', async (_what, code, message) => {
  expect(await failureOf(200, { code, message, data: false })).toBe('missing')
})

it('takes a breakdown of the service for one that may pass', async () => {
  // The service gives it the code of a missing session, and HTTP 200.
  const body = { code: 102, message: 'Internal server error', data: false }
  expect(await failureOf(200, body)).toBe('failed')
  expect(await failureOf(502, {})).toBe('failed')
  expect(conversationFailure(new Error('offline'))).toBe('failed')
})

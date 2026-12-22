import { createHash, webcrypto } from 'node:crypto'
import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { attemptReference } from '@/api/creative-checksum'
import { APIError } from '@/api/client'
import { jobs, type Plan, type Receipt } from '@/api/creative-jobs'
import { ambiguous, corresponding } from '@/pages/creative/stage/attempt'
import {
  useSubmission,
  type Submit,
} from '@/pages/creative/stage/use-submission'
import { SessionProvider } from '@/pages/creative/session'
import { caps, data, space, receipt } from './studio-fixtures'

const clip = data.revision.document.clips[0].id
const attempt = (key: string) =>
  createHash('sha256')
    .update(JSON.stringify(['studio-attempt/1', key]))
    .digest('hex')
const body: Plan = {
  clip_id: clip,
  revision_id: data.revision.id,
  model_id: newId(),
  assets: [],
  goal: 'Turn',
  language: 'en',
  confirm_one_call: true,
}
const input = { kind: 'plan' as const, body }
function row(key: string): Receipt {
  return {
    ...receipt,
    clip_id: clip,
    items: [],
    state: 'running',
    motion: { scope: 'action', base: 'a'.repeat(64), patch: null },
    attempt: attempt(key),
  }
}
let root: Root, client: QueryClient, submit: Submit
const choose = vi.fn(),
  visit = vi.fn()
function Screen() {
  const next = useSubmission({
    id: clip,
    subject: { start: 0, end: 120 },
    page: 'pgAgent',
    choose,
    visit,
  })
  useLayoutEffect(() => {
    submit = next
  })
  return null
}
const start = async () => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider data={data} caps={caps} space={space}>
            <Screen />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('crypto', webcrypto)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  root = createRoot(document.createElement('div'))
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})
it('binds exactly one revision, clip, operation and original key without transmitting the key in the list', async () => {
  const key = newId()
  const job = row(key)
  const match = {
    kind: 'plan' as const,
    revision: data.revision.id,
    clip,
    digest: attempt(key),
  }
  expect(await attemptReference(key)).toBe(match.digest)
  expect(corresponding([job], match)).toBe(job)
  expect(
    corresponding(
      [
        row(newId()),
        { ...job, kind: 'package' },
        { ...job, clip_id: newId() },
        { ...job, revision_id: newId() },
        { ...job, attempt: undefined },
      ],
      match,
    ),
  ).toBeUndefined()
  expect(corresponding([job], { ...match, kind: 'bake' })).toBeUndefined()
  expect(ambiguous(new APIError(409, '', 'job_busy'))).toBe(false)
  expect(ambiguous(new APIError(503, '', 'engine_unavailable'))).toBe(false)
  expect(ambiguous(new APIError(0, 'NETWORK_ERROR', 'offline'))).toBe(true)
})
it('resolves a lost response from a late receipt without sending the paid request twice', async () => {
  let key = ''
  let seen = 0
  const post = vi
    .spyOn(jobs, 'request')
    .mockImplementation(async (_pid, _kind, _body, k) => {
      key = k
      throw new APIError(408, 'TIMEOUT', 'timed out')
    })
  const read = vi.spyOn(jobs, 'list').mockImplementation(async () => {
    if (!key) return []
    seen++
    return seen > 1 ? [row(key)] : [row(newId())]
  })
  await start()
  await act(async () => {
    submit.rate('fine')
    submit.send(input)
    submit.send(input)
  })
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
      })
      expect(choose).toHaveBeenCalledWith(receipt.id)
    },
    { timeout: 3800 },
  )
  expect(visit).toHaveBeenCalledWith('pgWork')
  expect(read.mock.calls.length).toBeGreaterThanOrEqual(3)
  expect(post).toHaveBeenCalledOnce()
  expect(submit.quality).toBe('fine')
  expect(submit.recovering).toBe(false)
  expect(submit.error).toBeNull()
})

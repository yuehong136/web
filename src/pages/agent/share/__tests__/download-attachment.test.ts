import { createInstance } from 'i18next'
import { afterEach, expect, it, vi } from 'vitest'
import { mergeRuntimeAttachments } from '../../features/runtime-workbench/wait-messages'
import { downloadShareAttachment } from '../download-attachment'

const [file] = mergeRuntimeAttachments(
  [],
  [
    {
      doc_id: 'document',
      filename: 'answer file.json',
      mime_type: 'application/json',
      preview_url: '/ignored',
    },
  ],
)
const request = {
  file,
  agentId: 'agent',
  sessionId: 'session',
  betaToken: 'share-fixture',
  t: createInstance().t,
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('binds a shared response to the active session and preserves JSON file bytes', async () => {
  const bytes = '{"code":102,"message":"attachment data"}'
  const fetch = vi.fn().mockResolvedValue(new Response(bytes))
  vi.stubGlobal('fetch', fetch)
  const blob = vi.fn().mockReturnValue('blob:generated')
  const revoke = vi.fn()
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL = blob
      static override revokeObjectURL = revoke
    },
  )
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe(file.name)
      expect(this.href).toBe('blob:generated')
    })
  await downloadShareAttachment(request)
  expect(click).toHaveBeenCalledOnce()
  expect(await blob.mock.calls[0][0].text()).toEqual(bytes)
  expect(revoke).toHaveBeenCalledWith('blob:generated')
  const [path, options] = fetch.mock.calls[0]
  const url = new URL(path, 'https://fixture.invalid')
  expect(url.pathname).toBe('/api/v1/agents/attachments/document/download')
  expect(Object.fromEntries(url.searchParams)).toEqual({
    agent_id: 'agent',
    session_id: 'session',
    ext: 'json',
    filename: 'answer file.json',
  })
  expect(options.headers.Authorization).toBe('Bearer share-fixture')
  expect(options.credentials).toBe('omit')
  expect(options.redirect).toBe('error')
  expect(path).not.toContain(request.betaToken)
})

it('does not download before session creation, after reset or on access denial', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', fetch)
  await expect(
    downloadShareAttachment({ ...request, sessionId: null }),
  ).rejects.toThrow()
  await expect(
    downloadShareAttachment({ ...request, betaToken: '' }),
  ).rejects.toThrow()
  expect(fetch).not.toHaveBeenCalled()
  await expect(downloadShareAttachment(request)).rejects.toThrow(/404/)
  expect(fetch).toHaveBeenCalledOnce()
})

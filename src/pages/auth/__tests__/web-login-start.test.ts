// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const post = vi.hoisted(() => vi.fn())
vi.mock('@/api/client', () => ({
  apiClient: { post, get: vi.fn(), delete: vi.fn() },
}))

const { webLoginAPI } = await import('@/api/web-login')

beforeEach(() => post.mockReset())

describe('Feishu start requests', () => {
  it('asks for an in-client flow only when told to, and keeps the old body otherwise', async () => {
    post.mockResolvedValue({ outcome: 'disabled' })
    await webLoginAPI.startFeishu()
    await webLoginAPI.startFeishu({ inClient: true })
    await webLoginAPI.startFeishuLink()
    await webLoginAPI.startFeishuLink({ inClient: true })
    expect(post.mock.calls.map(([endpoint, body]) => [endpoint, body])).toEqual([
      ['/auth/feishu/start', {}],
      ['/auth/feishu/start', { in_client: true }],
      ['/users/me/login-identities/feishu/start', undefined],
      ['/users/me/login-identities/feishu/start', { in_client: true }],
    ])
    // Sign-in is anonymous; linking carries the session.
    expect(post.mock.calls[1][2]).toMatchObject({ skipAuth: true })
    expect(post.mock.calls[3][2]).not.toHaveProperty('skipAuth')
  })

  it('tells a redirect flow, an in-client flow and a refusal apart', async () => {
    const redirect = {
      authorize_url: 'https://accounts.feishu.cn/authorize?state=st',
      flow_secret: 'fs',
      expires_in: 600,
    }
    const inClient = { state: 'st', app_id: 'cli_app', flow_secret: 'fs', expires_in: 600 }
    post
      .mockResolvedValueOnce(redirect)
      .mockResolvedValueOnce(inClient)
      .mockResolvedValueOnce({ outcome: 'disabled' })
    expect(await webLoginAPI.startFeishu()).toEqual({ kind: 'flow', flow: redirect })
    expect(await webLoginAPI.startFeishu({ inClient: true })).toEqual({
      kind: 'in-client',
      flow: inClient,
    })
    expect(await webLoginAPI.startFeishuLink({ inClient: true })).toEqual({
      kind: 'blocked',
      outcome: 'disabled',
    })
  })
})

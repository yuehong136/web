// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.hoisted(() => vi.fn())
vi.mock('@/api/client', () => ({
  apiClient: { get, post: vi.fn(), delete: vi.fn() },
}))

const { webLoginAPI } = await import('@/api/web-login')

beforeEach(() => get.mockReset())

describe('sign-in options', () => {
  it('passes a well-formed answer through, asked anonymously', async () => {
    const options = {
      password: { enabled: true, registration: false },
      feishu: { enabled: true, domain: 'feishu', registration: 'approval' },
    }
    get.mockResolvedValue(options)
    await expect(webLoginAPI.getOptions()).resolves.toEqual(options)
    expect(get).toHaveBeenCalledWith(
      '/auth/login-options',
      expect.objectContaining({ skipAuth: true }),
    )
  })

  it.each([
    ['an empty list', []],
    ['a proxy page', '<!doctype html><html></html>'],
    ['nothing', null],
    ['no password entry', { feishu: { enabled: false } }],
    [
      'a flag that is not a boolean',
      { password: { enabled: 'yes' }, feishu: { enabled: false } },
    ],
  ])('fails on %s instead of handing it to the page', async (_, answer) => {
    get.mockResolvedValue(answer)
    await expect(webLoginAPI.getOptions()).rejects.toThrow(/unexpected shape/)
  })
})

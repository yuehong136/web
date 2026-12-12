// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LoginOptions } from '@/api/web-login'

type InClient = typeof import('../feishu/in-client')

const FEISHU_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Lark/7.30.0 LarkLocale/zh_CN ChannelName/Feishu'
const LARK_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Lark/7.30.0 LarkLocale/en_US'
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'

const feishuOn = (domain: 'feishu' | 'lark' = 'feishu'): LoginOptions => ({
  password: { enabled: true, registration: false },
  feishu: { enabled: true, domain, registration: 'approval' },
})

/** A fresh module: the SDK load is cached per page. */
const fresh = async (): Promise<InClient> => {
  document.head.innerHTML = ''
  vi.resetModules()
  return import('../feishu/in-client')
}

const scripts = () =>
  [...document.querySelectorAll<HTMLScriptElement>('script')].filter((script) =>
    script.src.includes('h5-js-sdk'),
  )

const loadScript = () => scripts()[0]!.dispatchEvent(new Event('load'))

interface Answer {
  code?: unknown
  errno?: unknown
  errString?: unknown
}
type RequestAccess = (options: {
  appID: string
  scopeList: string[]
  state: string
  success: (answer: Answer) => void
  fail: (answer: Answer) => void
}) => void

/** The Feishu client's globals, as the JSSDK sets them up. */
const client = ({
  ready = (callback: () => void) => callback(),
  requestAccess,
}: {
  ready?: (callback: () => void) => void
  requestAccess?: RequestAccess
}) => {
  vi.stubGlobal('h5sdk', { ready })
  vi.stubGlobal('tt', requestAccess ? { requestAccess } : {})
}

/** Runs requestFeishuAccess with the SDK script loading as it would. */
const request = async (module: InClient) => {
  const pending = module.requestFeishuAccess('cli_app', 'st1')
  // Settle the outcome even if a test only inspects it later.
  pending.catch(() => {})
  await Promise.resolve()
  loadScript()
  return pending
}

beforeEach(() => {
  document.head.innerHTML = ''
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('in-client detection', () => {
  it('recognises the Feishu and Lark clients by their user agent', async () => {
    const { isFeishuClient } = await fresh()
    expect(isFeishuClient(FEISHU_UA)).toBe(true)
    expect(isFeishuClient(LARK_UA)).toBe(true)
    expect(isFeishuClient('mozilla/5.0 feishu/7.1')).toBe(true)
    expect(isFeishuClient(CHROME_UA)).toBe(false)
  })

  it('signs in in-client only on Feishu, with Feishu sign-in on', async () => {
    const { canSignInInClient } = await fresh()
    expect(canSignInInClient(feishuOn(), FEISHU_UA)).toBe(true)
    // Lark keeps the redirect flow; its client is untested.
    expect(canSignInInClient(feishuOn('lark'), LARK_UA)).toBe(false)
    expect(canSignInInClient(feishuOn(), CHROME_UA)).toBe(false)
    expect(
      canSignInInClient(
        { ...feishuOn(), feishu: { ...feishuOn().feishu, enabled: false } },
        FEISHU_UA,
      ),
    ).toBe(false)
    expect(canSignInInClient(undefined, FEISHU_UA)).toBe(false)
  })
})

describe('loadFeishuJssdk', () => {
  it('adds the pinned SDK once, checked by its integrity hash', async () => {
    const module = await fresh()
    const first = module.loadFeishuJssdk()
    const second = module.loadFeishuJssdk()
    expect(second).toBe(first)
    expect(scripts()).toHaveLength(1)
    const [script] = scripts()
    expect(script.src).toBe(
      'https://lf-scm-cn.feishucdn.com/lark/op/h5-js-sdk-1.5.50.js',
    )
    expect(script.integrity).toBe(module.FEISHU_JSSDK_INTEGRITY)
    expect(script.integrity).toMatch(/^sha384-/)
    expect(script.crossOrigin).toBe('anonymous')
    loadScript()
    await expect(first).resolves.toBeUndefined()
    await module.loadFeishuJssdk()
    expect(scripts()).toHaveLength(1)
  })

  it('gives up on a failed load and tries afresh next time', async () => {
    const module = await fresh()
    const loading = module.loadFeishuJssdk()
    scripts()[0]!.dispatchEvent(new Event('error'))
    await expect(loading).rejects.toMatchObject({
      kind: 'failed',
      errno: null,
      reason: 'sdk-load-failed',
    })
    expect(scripts()).toHaveLength(0)
    void module.loadFeishuJssdk()
    expect(scripts()).toHaveLength(1)
  })

  it('gives up when the SDK does not load in time', async () => {
    vi.useFakeTimers()
    const module = await fresh()
    const loading = module.loadFeishuJssdk()
    loading.catch(() => {})
    await vi.advanceTimersByTimeAsync(module.JSSDK_LOAD_TIMEOUT_MS)
    await expect(loading).rejects.toMatchObject({
      kind: 'failed',
      reason: 'sdk-load-timeout',
    })
    expect(scripts()).toHaveLength(0)
  })
})

describe('requestFeishuAccess', () => {
  it('asks the client after h5sdk.ready and resolves the code', async () => {
    const order: string[] = []
    const requestAccess = vi.fn<RequestAccess>((options) => {
      order.push('requestAccess')
      options.success({ code: 'c0de' })
    })
    client({
      ready: (callback) => {
        order.push('ready')
        callback()
      },
      requestAccess,
    })
    await expect(request(await fresh())).resolves.toBe('c0de')
    expect(order).toEqual(['ready', 'requestAccess'])
    expect(requestAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        appID: 'cli_app',
        scopeList: [],
        state: 'st1',
      }),
    )
  })

  it('reads a refusal in the consent dialog as cancelled', async () => {
    client({ requestAccess: (options) => options.fail({ errno: 2700002 }) })
    await expect(request(await fresh())).rejects.toMatchObject({
      kind: 'cancelled',
      errno: 2700002,
      reason: 'refused',
    })
  })

  it('reads errno 103 (a client before 6.9.0) as unsupported', async () => {
    client({ requestAccess: (options) => options.fail({ errno: '103' }) })
    await expect(request(await fresh())).rejects.toMatchObject({
      kind: 'unsupported',
      errno: 103,
    })
  })

  it('calls a client without requestAccess unsupported', async () => {
    client({})
    await expect(request(await fresh())).rejects.toMatchObject({
      kind: 'unsupported',
      errno: null,
      reason: 'jsapi-missing',
    })
  })

  it('fails on any other errno and on an answer without a code', async () => {
    client({
      requestAccess: (options) =>
        options.fail({ errno: 2700001, errString: 'internal error' }),
    })
    await expect(request(await fresh())).rejects.toMatchObject({
      kind: 'failed',
      errno: 2700001,
      reason: 'internal error',
    })
    client({ requestAccess: (options) => options.success({}) })
    await expect(request(await fresh())).rejects.toMatchObject({
      kind: 'failed',
      reason: 'no-code',
    })
  })

  it('fails when the SDK never becomes ready', async () => {
    vi.useFakeTimers()
    const requestAccess = vi.fn<RequestAccess>()
    client({ ready: () => {}, requestAccess })
    const module = await fresh()
    const pending = request(module)
    pending.catch(() => {})
    await vi.advanceTimersByTimeAsync(module.JSSDK_READY_TIMEOUT_MS)
    await expect(pending).rejects.toMatchObject({
      kind: 'failed',
      reason: 'ready-timeout',
    })
    expect(requestAccess).not.toHaveBeenCalled()
  })

  it('stops waiting for a consent dialog that never answers', async () => {
    vi.useFakeTimers()
    client({ requestAccess: () => {} })
    const module = await fresh()
    const pending = request(module)
    pending.catch(() => {})
    await vi.advanceTimersByTimeAsync(module.REQUEST_ACCESS_TIMEOUT_MS)
    // Not a refusal: the user may still be reading the dialog.
    await expect(pending).rejects.toMatchObject({
      kind: 'timed-out',
      errno: null,
      reason: 'request-timeout',
    })
  })
})

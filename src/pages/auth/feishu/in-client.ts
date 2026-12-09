/**
 * Sign-in inside the Feishu client: the client hands the page a one-time
 * code through its JSAPI (`tt.requestAccess`), so there is no trip through
 * Feishu's authorize page. Used only where the client says it is Feishu and
 * the sign-in options say Feishu (not Lark); anything that goes wrong falls
 * back to the redirect flow.
 *
 * What Feishu's docs promise: requestAccess needs client 6.9.0 or later, runs
 * after `h5sdk.ready`, needs no `h5sdk.config` signature, has no PKCE and
 * works only on a page listed among the app's redirect URLs (the callback
 * page). Its code is single use and valid for three minutes.
 */
import type { LoginOptions } from '@/api/web-login'

export const FEISHU_JSSDK_URL =
  'https://lf-scm-cn.feishucdn.com/lark/op/h5-js-sdk-1.5.50.js'
/** The CDN answers with `Access-Control-Allow-Origin: *`, so SRI can check it. */
export const FEISHU_JSSDK_INTEGRITY =
  'sha384-augB+qWdutSXbwzDQi5+RAKj92n8vdH2nIgbX/OMFCPmQQfHbxZIy5X/eEcQ4lcz'

export const JSSDK_LOAD_TIMEOUT_MS = 10_000
export const JSSDK_READY_TIMEOUT_MS = 8_000
/** The user may be reading Feishu's consent dialog: give them time. */
export const REQUEST_ACCESS_TIMEOUT_MS = 60_000

/** The user turned down Feishu's consent dialog. */
export const ERRNO_USER_REFUSED = 2700002
/** The client predates requestAccess (before 6.9.0). */
export const ERRNO_UNSUPPORTED = 103

/**
 * - `cancelled`: the user turned the consent dialog down.
 * - `timed-out`: the client gave no answer in time. Its dialog may still be
 *   open, so like `cancelled` the page asks how to go on rather than
 *   switching flows under it, but it does not say the user declined.
 * - `unsupported`: this client cannot do it; the redirect flow can.
 * - `failed`: the SDK or the client misbehaved; the redirect flow can.
 */
export type FeishuAccessFailureKind =
  | 'cancelled'
  | 'timed-out'
  | 'unsupported'
  | 'failed'

export class FeishuAccessError extends Error {
  readonly kind: FeishuAccessFailureKind
  /** Feishu's errno when the client gave one. */
  readonly errno: number | null
  /** What went wrong, for the technical details. */
  readonly reason: string

  constructor(
    kind: FeishuAccessFailureKind,
    errno: number | null,
    reason: string,
  ) {
    super(reason)
    this.name = 'FeishuAccessError'
    this.kind = kind
    this.errno = errno
    this.reason = reason
  }
}

interface RequestAccessAnswer {
  code?: unknown
  errno?: unknown
  errString?: unknown
}

interface FeishuHost {
  h5sdk?: { ready?: (callback: () => void) => void }
  tt?: {
    requestAccess?: (options: {
      appID: string
      scopeList: string[]
      state: string
      success: (answer: RequestAccessAnswer) => void
      fail: (answer: RequestAccessAnswer) => void
    }) => void
  }
}

/** The Feishu (or Lark) client's in-app browser says so in its user agent. */
export const isFeishuClient = (userAgent: string): boolean =>
  /Feishu|Lark/i.test(userAgent)

const currentUserAgent = () =>
  typeof navigator === 'undefined' ? '' : navigator.userAgent

/**
 * In-client sign-in applies: inside the client, Feishu sign-in on, and on
 * Feishu itself. Lark keeps the redirect flow (its client is untested).
 */
export const canSignInInClient = (
  options: LoginOptions | undefined,
  userAgent: string = currentUserAgent(),
): boolean =>
  Boolean(
    options?.feishu.enabled &&
      options.feishu.domain === 'feishu' &&
      isFeishuClient(userAgent),
  )

let loading: Promise<void> | null = null

/** Adds Feishu's JSSDK to the page once; a failed load may be tried again. */
export function loadFeishuJssdk(): Promise<void> {
  if (loading) return loading
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = FEISHU_JSSDK_URL
    script.integrity = FEISHU_JSSDK_INTEGRITY
    script.crossOrigin = 'anonymous'
    script.async = true
    const fail = (reason: string) => {
      window.clearTimeout(timer)
      script.remove()
      loading = null
      reject(new FeishuAccessError('failed', null, reason))
    }
    const timer = window.setTimeout(
      () => fail('sdk-load-timeout'),
      JSSDK_LOAD_TIMEOUT_MS,
    )
    script.onload = () => {
      window.clearTimeout(timer)
      resolve()
    }
    script.onerror = () => fail('sdk-load-failed')
    document.head.append(script)
  })
  return loading
}

const whenReady = (host: FeishuHost) =>
  new Promise<void>((resolve, reject) => {
    const ready = host.h5sdk?.ready
    if (typeof ready !== 'function') {
      reject(new FeishuAccessError('failed', null, 'sdk-missing'))
      return
    }
    const timer = window.setTimeout(
      () => reject(new FeishuAccessError('failed', null, 'ready-timeout')),
      JSSDK_READY_TIMEOUT_MS,
    )
    ready(() => {
      window.clearTimeout(timer)
      resolve()
    })
  })

const errnoOf = (answer: RequestAccessAnswer): number | null => {
  const value =
    typeof answer.errno === 'string' ? Number(answer.errno.trim()) : answer.errno
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

const failureOf = (answer: RequestAccessAnswer | undefined) => {
  const errno = answer ? errnoOf(answer) : null
  if (errno === ERRNO_USER_REFUSED)
    return new FeishuAccessError('cancelled', errno, 'refused')
  if (errno === ERRNO_UNSUPPORTED)
    return new FeishuAccessError('unsupported', errno, 'client-too-old')
  const detail =
    typeof answer?.errString === 'string' && answer.errString.trim()
      ? answer.errString.trim()
      : 'request-failed'
  return new FeishuAccessError('failed', errno, detail)
}

/**
 * Asks the Feishu client for a sign-in code for `appId`; `state` names the
 * flow it belongs to. Resolves the code or rejects with a FeishuAccessError.
 * No `requestAuthCode` fallback: Feishu deprecated it, and the redirect flow
 * covers older clients.
 */
export async function requestFeishuAccess(
  appId: string,
  state: string,
): Promise<string> {
  await loadFeishuJssdk()
  const host = window as unknown as FeishuHost
  await whenReady(host)
  const requestAccess = host.tt?.requestAccess
  if (typeof requestAccess !== 'function')
    throw new FeishuAccessError('unsupported', null, 'jsapi-missing')
  return new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new FeishuAccessError('timed-out', null, 'request-timeout')),
      REQUEST_ACCESS_TIMEOUT_MS,
    )
    const settle = (outcome: () => void) => {
      window.clearTimeout(timer)
      outcome()
    }
    try {
      requestAccess({
        appID: appId,
        scopeList: [],
        state,
        success: (answer) =>
          settle(() =>
            typeof answer?.code === 'string' && answer.code
              ? resolve(answer.code)
              : reject(new FeishuAccessError('failed', null, 'no-code')),
          ),
        fail: (answer) => settle(() => reject(failureOf(answer))),
      })
    } catch {
      settle(() => reject(new FeishuAccessError('failed', null, 'request-threw')))
    }
  })
}

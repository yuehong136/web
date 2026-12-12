/**
 * What the browser keeps while it is away at Feishu's authorize page.
 *
 * The server holds the flow (state, PKCE verifier) for ten minutes; the tab
 * keeps only the flow secret that proves it started the flow, what the flow
 * is for and where to land afterwards. sessionStorage, keyed by state, so a
 * flow belongs to the tab that started it and a second tab cannot finish it.
 *
 * An in-client flow (inside the Feishu client) never leaves the page: the
 * callback page finds the tab's pending record and asks the client for the
 * code itself.
 */

export type FeishuIntent = 'login' | 'link'

export interface FeishuFlowRecord {
  flowSecret: string
  intent: FeishuIntent
  /** In-app path to land on afterwards. */
  returnTo: string
  /** The callback page asks the Feishu client for the code (`tt.requestAccess`). */
  inClient?: boolean
  /** The Feishu app an in-client flow asks the client to authorise. */
  appId?: string
}

/** An in-client flow this tab started and the callback page has to finish. */
export interface PendingInClientFlow {
  state: string
  record: FeishuFlowRecord & { inClient: true; appId: string }
}

interface StoredFlow extends FeishuFlowRecord {
  expiresAt: number
}

const FLOW_PREFIX = 'feishu-login:flow:'
const LAST_ACCOUNT_KEY = 'feishu-login:last-account'
const NO_AUTO_SIGN_IN_KEY = 'feishu-login:no-auto-sign-in'

/** Every storage call may throw (disabled storage, quota, private mode). */
const attempt = <T>(read: () => T, fallback: T): T => {
  try {
    return read()
  } catch {
    return fallback
  }
}

/** The `state` Feishu will send back, read from the authorize URL. */
export const flowStateOf = (authorizeUrl: string): string | null =>
  attempt(() => new URL(authorizeUrl).searchParams.get('state'), null)

const dropExpired = (now: number) => {
  for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
    const key = sessionStorage.key(index)
    if (!key?.startsWith(FLOW_PREFIX)) continue
    const stored = parseFlow(sessionStorage.getItem(key))
    if (!stored || stored.expiresAt <= now) sessionStorage.removeItem(key)
  }
}

const parseFlow = (raw: string | null): StoredFlow | null => {
  if (!raw) return null
  const value = attempt(() => JSON.parse(raw) as unknown, null)
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  if (
    typeof record.flowSecret !== 'string' ||
    (record.intent !== 'login' && record.intent !== 'link') ||
    typeof record.returnTo !== 'string' ||
    typeof record.expiresAt !== 'number'
  )
    return null
  return {
    flowSecret: record.flowSecret,
    intent: record.intent,
    returnTo: record.returnTo,
    ...(record.inClient === true ? { inClient: true } : {}),
    ...(typeof record.appId === 'string' ? { appId: record.appId } : {}),
    expiresAt: record.expiresAt,
  }
}

const recordOf = (stored: StoredFlow): FeishuFlowRecord => ({
  flowSecret: stored.flowSecret,
  intent: stored.intent,
  returnTo: stored.returnTo,
  ...(stored.inClient ? { inClient: true } : {}),
  ...(stored.appId ? { appId: stored.appId } : {}),
})

/** Returns false when the tab cannot keep the record (the flow cannot finish). */
export function saveFlow(
  state: string,
  record: FeishuFlowRecord,
  expiresInSeconds: number,
  now = Date.now(),
): boolean {
  return attempt(() => {
    dropExpired(now)
    const stored: StoredFlow = {
      ...record,
      expiresAt: now + expiresInSeconds * 1000,
    }
    sessionStorage.setItem(`${FLOW_PREFIX}${state}`, JSON.stringify(stored))
    return true
  }, false)
}

/** Reads and forgets the record: a flow finishes at most once. */
export function takeFlow(
  state: string,
  now = Date.now(),
): FeishuFlowRecord | null {
  return attempt(() => {
    const key = `${FLOW_PREFIX}${state}`
    const stored = parseFlow(sessionStorage.getItem(key))
    sessionStorage.removeItem(key)
    if (!stored || stored.expiresAt <= now) return null
    return recordOf(stored)
  }, null)
}

/**
 * This tab's newest in-client flow that has not expired, left in place: the
 * callback page takes it when it finishes or gives up.
 */
export function findInClientFlow(now = Date.now()): PendingInClientFlow | null {
  return attempt(() => {
    let found: (PendingInClientFlow & { expiresAt: number }) | null = null
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index)
      if (!key?.startsWith(FLOW_PREFIX)) continue
      const stored = parseFlow(sessionStorage.getItem(key))
      if (!stored?.inClient || !stored.appId || stored.expiresAt <= now) continue
      if (found && found.expiresAt >= stored.expiresAt) continue
      found = {
        state: key.slice(FLOW_PREFIX.length),
        record: { ...recordOf(stored), inClient: true, appId: stored.appId },
        expiresAt: stored.expiresAt,
      }
    }
    return found && { state: found.state, record: found.record }
  }, null)
}

/**
 * Inside the Feishu client the sign-in page signs in on its own. After an
 * explicit sign-out, or when the user chose another way in, it must not: the
 * flag says so for the rest of the tab's life, until the next sign-in.
 */
export function suppressAutoSignIn() {
  attempt(() => sessionStorage.setItem(NO_AUTO_SIGN_IN_KEY, '1'), undefined)
}

export function allowAutoSignIn() {
  attempt(() => sessionStorage.removeItem(NO_AUTO_SIGN_IN_KEY), undefined)
}

export const autoSignInSuppressed = (): boolean =>
  attempt(() => sessionStorage.getItem(NO_AUTO_SIGN_IN_KEY) === '1', false)

/**
 * The Feishu account last used to sign in on this device, shown on the
 * sign-in page as "continue as …". Display only: it proves nothing and the
 * next sign-in still goes through Feishu.
 */
export interface RememberedFeishuAccount {
  name: string
  avatarUrl: string | null
}

export function rememberFeishuAccount(account: RememberedFeishuAccount) {
  attempt(
    () => localStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify(account)),
    undefined,
  )
}

export function forgetFeishuAccount() {
  attempt(() => localStorage.removeItem(LAST_ACCOUNT_KEY), undefined)
}

export function readRememberedFeishuAccount(): RememberedFeishuAccount | null {
  return attempt(() => {
    const raw = localStorage.getItem(LAST_ACCOUNT_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Record<string, unknown> | null
    if (!value || typeof value.name !== 'string' || !value.name.trim())
      return null
    return {
      name: value.name,
      avatarUrl: typeof value.avatarUrl === 'string' ? value.avatarUrl : null,
    }
  }, null)
}

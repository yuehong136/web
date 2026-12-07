/**
 * The admin form for Feishu sign-in: what is being edited, what a save sends
 * (only changed, editable fields) and what the backend would refuse, checked
 * here first so the admin sees why before saving.
 */
import type {
  AdminFeishuLogin,
  AdminFeishuLoginUpdate,
  FeishuLoginField,
} from '@/api/admin'

export interface FeishuDraft {
  enabled: boolean
  appId: string
  domain: AdminFeishuLogin['domain']
  redirectUri: string
  registration: AdminFeishuLogin['registration']
  allowedTenantKeys: string[]
  /** A new App Secret; empty keeps the stored one. */
  newSecret: string
  /** Remove the stored App Secret. */
  clearSecret: boolean
}

export type FeishuDraftProblem =
  | 'needs-credentials'
  | 'app-id-needs-secret'
  | 'redirect-uri'

export const draftFrom = (saved: AdminFeishuLogin): FeishuDraft => ({
  enabled: saved.enabled,
  appId: saved.app_id,
  domain: saved.domain,
  redirectUri: saved.redirect_uri,
  registration: saved.registration,
  allowedTenantKeys: [...saved.allowed_tenant_keys],
  newSecret: '',
  clearSecret: false,
})

export const isLocked = (saved: AdminFeishuLogin, field: FeishuLoginField) =>
  saved.locked.includes(field)

export const normalizeTenantKeys = (keys: readonly string[]) => [
  ...new Set(keys.map((key) => key.trim()).filter(Boolean)),
]

const sameKeys = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((key, index) => key === right[index])

/** The update a save sends: changed fields the deployment does not set. */
export function changesOf(
  saved: AdminFeishuLogin,
  draft: FeishuDraft,
): AdminFeishuLoginUpdate {
  const changes: AdminFeishuLoginUpdate = {}
  const editable = (field: FeishuLoginField) => !isLocked(saved, field)
  if (editable('enabled') && draft.enabled !== saved.enabled)
    changes.enabled = draft.enabled
  if (editable('app_id') && draft.appId.trim() !== saved.app_id)
    changes.app_id = draft.appId.trim()
  if (editable('domain') && draft.domain !== saved.domain)
    changes.domain = draft.domain
  if (editable('redirect_uri') && draft.redirectUri.trim() !== saved.redirect_uri)
    changes.redirect_uri = draft.redirectUri.trim()
  if (editable('registration') && draft.registration !== saved.registration)
    changes.registration = draft.registration
  const keys = normalizeTenantKeys(draft.allowedTenantKeys)
  if (editable('allowed_tenant_keys') && !sameKeys(keys, saved.allowed_tenant_keys))
    changes.allowed_tenant_keys = keys
  if (editable('app_secret')) {
    if (draft.newSecret.trim()) changes.app_secret = draft.newSecret.trim()
    else if (draft.clearSecret && saved.app_secret_set)
      changes.clear_app_secret = true
  }
  return changes
}

const isWebUrl = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

/** What the backend would refuse in this draft, the first problem only. */
export function problemOf(
  saved: AdminFeishuLogin,
  draft: FeishuDraft,
): FeishuDraftProblem | null {
  const redirectUri = draft.redirectUri.trim()
  if (redirectUri && !isWebUrl(redirectUri)) return 'redirect-uri'
  const hasSecret =
    Boolean(draft.newSecret.trim()) ||
    (saved.app_secret_set && !saved.app_secret_unreadable && !draft.clearSecret)
  if (draft.enabled && !(draft.appId.trim() && hasSecret && redirectUri))
    return 'needs-credentials'
  const changes = changesOf(saved, draft)
  // A stored secret belongs to one app, so a new App ID needs its secret
  // (clearing the old one is not enough).
  if (
    changes.app_id !== undefined &&
    saved.app_secret_set &&
    !isLocked(saved, 'app_secret') &&
    !changes.app_secret
  )
    return 'app-id-needs-secret'
  return null
}

/** The redirect URI this web app answers on, to suggest when none is set. */
export const suggestedRedirectUri = (origin: string, callbackPath: string) =>
  `${origin.replace(/\/+$/, '')}${callbackPath}`

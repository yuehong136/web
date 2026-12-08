/**
 * Which moment of the conversation a Feishu answer opens, and the next steps
 * it offers. Pure, so every outcome is covered by unit tests; the page only
 * draws what this returns.
 */
import type { FeishuOutcome, FeishuResult } from '@/api/web-login'
import type { FeishuIntent } from './flow-storage'

export type FeishuMoment =
  /** Signed in to an existing account: the page leaves at once. */
  | 'signed-in'
  /** ④ open registration created the account. */
  | 'welcome-new'
  /** ③ (sign-in page) or the settings page's link finished. */
  | 'linked'
  /** ① first visit: register or link. */
  | 'first-visit'
  /** ⑤ waiting for an administrator. */
  | 'pending'
  /** ⑥ registration closed. */
  | 'closed'
  | 'rejected'
  /** ⑦ the user is outside the Feishu app's availability scope. */
  | 'not-in-scope'
  /** ⑧ the organisation is not on the allow-list. */
  | 'tenant-not-allowed'
  /** ⑨ the user cancelled on Feishu's page. */
  | 'denied'
  /** ⑩ the flow expired, was replayed or belongs to another tab. */
  | 'expired'
  | 'account-disabled'
  | 'provider-account-unavailable'
  | 'identity-in-use'
  | 'already-linked'
  /** ⑫ wrong email or password in the link form. */
  | 'invalid-credentials'
  | 'unavailable'
  | 'disabled'
  | 'misconfigured'
  /** The organisation admits existing accounts only: link one first. */
  | 'link-required'
  /** The organisation has not set this person up yet. */
  | 'not-provisioned'
  /** The account is not a member of the organisation. */
  | 'not-a-member'
  /** Left, frozen or not activated in the organisation's directory. */
  | 'directory-inactive'
  /** This Feishu account and the account it would sign in to disagree. */
  | 'identity-conflict'
  /** The organisation's connection needs an administrator. */
  | 'enterprise-unavailable'

export type FeishuAction =
  | 'create-account'
  | 'request-access'
  | 'link-account'
  | 'retry-feishu'
  | 'use-email'
  | 'back-to-sign-in'
  | 'copy-request'
  | 'continue'
  | 'ask-question'
  | 'upload-document'
  | 'back-to-settings'

export interface FeishuView {
  moment: FeishuMoment
  /** First is the primary step. */
  actions: FeishuAction[]
}

const MOMENTS: Record<FeishuOutcome, FeishuMoment> = {
  signed_in: 'signed-in',
  linked: 'linked',
  account_not_found: 'first-visit',
  pending_approval: 'pending',
  registration_closed: 'closed',
  registration_rejected: 'rejected',
  tenant_not_allowed: 'tenant-not-allowed',
  not_in_app_scope: 'not-in-scope',
  access_denied: 'denied',
  expired: 'expired',
  account_disabled: 'account-disabled',
  provider_account_unavailable: 'provider-account-unavailable',
  identity_in_use: 'identity-in-use',
  already_linked: 'already-linked',
  invalid_credentials: 'invalid-credentials',
  unavailable: 'unavailable',
  disabled: 'disabled',
  misconfigured: 'misconfigured',
  link_required: 'link-required',
  not_provisioned: 'not-provisioned',
  not_a_member: 'not-a-member',
  directory_inactive: 'directory-inactive',
  identity_conflict: 'identity-conflict',
  enterprise_unavailable: 'enterprise-unavailable',
}

const momentOf = (result: FeishuResult): FeishuMoment => {
  if (result.outcome === 'signed_in' && result.account_created)
    return 'welcome-new'
  // A closed registration answers an unknown account with its mode, not with
  // registration_closed: only register says that.
  if (result.outcome === 'account_not_found' && result.registration === 'closed')
    return 'closed'
  return MOMENTS[result.outcome] ?? 'misconfigured'
}

const RETRYABLE = new Set<FeishuMoment>([
  'denied',
  'expired',
  'unavailable',
  'provider-account-unavailable',
])

/**
 * The settings page linked Feishu to the signed-in account: every answer
 * leads back there, a retry where trying again can help.
 */
const linkView = (moment: FeishuMoment): FeishuView => ({
  moment,
  actions: RETRYABLE.has(moment)
    ? ['retry-feishu', 'back-to-settings']
    : ['back-to-settings'],
})

export function feishuView(
  result: FeishuResult,
  intent: FeishuIntent,
  options: { passwordEnabled: boolean },
): FeishuView {
  const moment = momentOf(result)
  if (intent === 'link') return linkView(moment)

  const leave: FeishuAction = options.passwordEnabled
    ? 'use-email'
    : 'back-to-sign-in'
  // Linking needs the ticket that names this Feishu account.
  const link: FeishuAction[] = result.ticket ? ['link-account'] : []
  const view = (actions: FeishuAction[]): FeishuView => ({ moment, actions })

  switch (moment) {
    case 'signed-in':
      return view([])
    case 'welcome-new':
      return view(['ask-question', 'upload-document'])
    case 'linked':
      return view(['continue'])
    case 'first-visit':
      return view([
        result.registration === 'open' ? 'create-account' : 'request-access',
        ...link,
      ])
    case 'pending':
      return view(link.length ? link : [leave])
    case 'closed':
    case 'rejected':
      return view([...link, 'copy-request'])
    case 'link-required':
      // Proving an account takes its password; without password sign-in only an admin can help.
      return view(
        options.passwordEnabled && link.length
          ? [...link, 'copy-request']
          : ['copy-request', leave],
      )
    case 'not-in-scope':
    case 'tenant-not-allowed':
    case 'not-provisioned':
    case 'not-a-member':
      return view(['copy-request', leave])
    case 'denied':
      return view(['retry-feishu', leave])
    case 'expired':
      return view(['retry-feishu'])
    case 'unavailable':
    case 'provider-account-unavailable':
      return view(['retry-feishu', leave])
    case 'invalid-credentials':
      return view(link)
    case 'account-disabled':
    case 'identity-in-use':
    case 'already-linked':
    case 'disabled':
    case 'misconfigured':
    case 'directory-inactive':
    case 'identity-conflict':
    case 'enterprise-unavailable':
      return view([leave])
  }
}

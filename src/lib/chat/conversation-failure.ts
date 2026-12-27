import { APIError } from '@/api/client'
import { isOutage } from '@/lib/is-outage'

/**
 * Why a saved conversation is not shown: it is gone, or not for this account
 * (the service does not say which), or it could not be read this time.
 */
export type ConversationFailure = 'missing' | 'failed'

/**
 * The service answers a request it understood with HTTP 200 and a code: 102
 * for a session that is not there, 109 for an app this account cannot use.
 */
export const conversationFailure = (error: unknown): ConversationFailure =>
  error instanceof APIError &&
  !isOutage(error) &&
  (['102', '109'].includes(error.code) || [403, 404].includes(error.status))
    ? 'missing'
    : 'failed'

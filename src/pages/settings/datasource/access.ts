import { APIError } from '@/api/client'

/**
 * Not this account's, or nobody is signed in. The backend says the same of a
 * source that is gone. Asking again changes nothing.
 */
export const isNoAccess = (error: unknown): boolean =>
  error instanceof APIError &&
  ([401, 403].includes(error.status) ||
    ['102', '109', '403'].includes(error.code))

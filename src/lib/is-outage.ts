import { APIError } from '@/api/client-types'

/**
 * The request got no answer, or the service broke down over it. Neither says
 * anything about what was asked for. A breakdown can also come with HTTP 200
 * and code 102, which is the code for what is not there.
 */
export const isOutage = (error: unknown) =>
  error instanceof APIError &&
  (error.status === 0 ||
    error.status === 408 ||
    error.status === 429 ||
    error.status >= 500 ||
    error.message === 'Internal server error')

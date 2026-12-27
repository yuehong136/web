import { expect, it } from 'vitest'
import { APIError } from '@/api/client'
import { isOutage } from '../is-outage'

it.each([
  [0, 'NETWORK_ERROR', 'offline', true],
  [408, 'TIMEOUT', 'timeout', true],
  [429, '429', 'slow down', true],
  [502, '502', 'Bad gateway', true],
  // The service gives it the code of what is not there, and HTTP 200.
  [200, '102', 'Internal server error', true],
  [200, '102', "Can't find this Search App!", false],
  [403, 'FORBIDDEN', 'Forbidden', false],
])('reads %i, code %s, "%s" as an outage: %s', (status, code, text, outage) => {
  expect(isOutage(new APIError(status, code, text))).toBe(outage)
})

import { expect, it } from 'vitest'

import type { MCPServer } from '@/types/mcp'

import { serverUpdatedAt } from '../mcp-utils'

const at = (times: Partial<MCPServer>) =>
  serverUpdatedAt({ id: 'a', ...times } as MCPServer)

it.each([
  ['2026-12-26 08:09:01'],
  ['2026-12-26T08:09:01'],
  ['2026-12-26T08:09:01Z'],
  ['2026-12-26T16:09:01+08:00'],
])(
  'reads the list’s update_date as UTC unless it says otherwise: %s',
  (raw) => {
    expect(at({ update_date: raw })).toBe(Date.UTC(2026, 11, 26, 8, 9, 1))
  },
)

it('prefers an exact timestamp and says nothing when there is none', () => {
  expect(
    at({ update_time: '1766736541000', update_date: '2020-01-01 00:00:00' }),
  ).toBe(1766736541000)
  expect(at({ create_time: '1766736541' })).toBe(1766736541000)
  expect(at({})).toBe(0)
  expect(at({ update_date: 'soon' })).toBe(0)
})

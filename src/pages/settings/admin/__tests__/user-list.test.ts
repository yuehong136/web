import { it, expect } from 'vitest'
import { UserStatusFilter } from '../types'
import { listUsers, userPage } from '../user-list'

const users = Array.from({ length: 12 }, (_, i) => ({
  email: 'user' + i + '@example.test',
  nickname: 'Person ' + (12 - i),
  is_active: i % 2 === 0,
  create_date: i === 6 ? null : '2026-03-' + String(10 + i),
}))
const order = (value: string) =>
  listUsers(users, '', UserStatusFilter.ALL, value, 'en-US')
it('filters all rows before sorting and slicing without changing the cached order', () => {
  const rows = listUsers(
    users,
    'PERSON',
    UserStatusFilter.ACTIVE,
    'nameAsc',
    'en-US',
  )
  expect(rows.length).toBe(6)
  expect(rows[0]).toBe(users[10])
  expect(
    listUsers(users, 'USER1@', UserStatusFilter.INACTIVE, 'emailDesc', 'en-US'),
  ).toEqual([users[1]])
  expect(order('newest')[0]).toBe(users[11])
  expect(order('oldest').at(-1)).toBe(users[6])
  expect(order('emailDesc')[0]).toBe(users[11])
  expect(order('original')[0].nickname).toBe('Person 12')
})
it('keeps pages in range after removal of the final results', () => {
  expect(userPage(order('emailAsc'), 2)).toEqual({
    page: 2,
    rows: users.slice(10),
  })
  expect(userPage(users.slice(0, 10), 2).page).toBe(1)
  expect(userPage([], 2)).toEqual({ rows: [], page: 1 })
})

import { UserStatusFilter, type AdminUser } from './types'

export const userOrders = [
  'original',
  'newest',
  'oldest',
  'nameAsc',
  'nameDesc',
  'emailAsc',
  'emailDesc',
] as const
export const USERS_PER_PAGE = 10

/** Keep the cache in server order so global totals and other consumers see the original list. */
export function listUsers(
  users: AdminUser[],
  keyword: string,
  status: UserStatusFilter,
  order: string,
  locale: string,
) {
  const needle = keyword.trim().toLowerCase()
  const result = users.filter((user) => {
    const matchesKeyword =
      !needle ||
      user.email.toLowerCase().includes(needle) ||
      user.nickname.toLowerCase().includes(needle)
    return (
      matchesKeyword &&
      (status === UserStatusFilter.ALL ||
        Boolean(user.is_active) === (status === UserStatusFilter.ACTIVE))
    )
  })
  if (order === 'original') return result
  const compare = new Intl.Collator(locale, {
    numeric: true,
    sensitivity: 'base',
  }).compare
  return result.sort((a, b) => {
    if (order === 'newest' || order === 'oldest') {
      const left = Date.parse(a.create_date ?? '')
      const right = Date.parse(b.create_date ?? '')
      if (Number.isNaN(left) || Number.isNaN(right))
        return Number(Number.isNaN(left)) - Number(Number.isNaN(right))
      return order === 'newest' ? right - left : left - right
    }
    const field = order.startsWith('email') ? 'email' : 'nickname'
    return (
      compare(a[field] || a.email, b[field] || b.email) *
      (order.endsWith('Desc') ? -1 : 1)
    )
  })
}

export function userPage(users: AdminUser[], requested: number) {
  const page = Math.min(
    requested,
    Math.max(1, Math.ceil(users.length / USERS_PER_PAGE)),
  )
  return {
    page,
    rows: users.slice((page - 1) * USERS_PER_PAGE, page * USERS_PER_PAGE),
  }
}

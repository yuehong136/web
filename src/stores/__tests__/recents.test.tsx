// @vitest-environment jsdom

import { act } from 'react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { useAuthStore } from '@/stores/auth'
import { createRecents } from '@/stores/recents'
import type { UserInfo } from '@/types/api'

const signIn = (id: string, tenant = 't') =>
  useAuthStore.setState({ user: { id, tenant_id: tenant } as UserInfo })
const signOut = () => useAuthStore.setState({ user: null })
const create = () => createRecents({ name: 'test-recents', limit: 3 })

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  localStorage.clear()
  signIn('a')
})
afterEach(() => {
  signOut()
  localStorage.clear()
})

it('keeps the last few once each, newest first, for the next visit', () => {
  const recents = create()
  for (const id of ['one', 'two', 'one', 'one']) recents.remember(id)
  expect(recents.get()).toEqual(['one', 'two'])
  recents.remember('three')
  recents.remember('four')
  expect(recents.get()).toEqual(['four', 'three', 'one'])
  expect(create().get()).toEqual(['four', 'three', 'one'])
})

it('belongs to one person in one tenant', () => {
  const recents = create()
  recents.remember('from a')
  signOut()
  expect(recents.get()).toEqual([])
  recents.remember('by nobody')
  signIn('b')
  expect(recents.get()).toEqual([])
  // Nothing was lost while the other only looked.
  signIn('a')
  expect(recents.get()).toEqual(['from a'])
  signIn('a', 'other tenant')
  expect(recents.get()).toEqual([])

  signIn('b')
  recents.remember('from b')
  expect(recents.get()).toEqual(['from b'])
  expect(localStorage.getItem('test-recents')).not.toContain('from a')
  signIn('a')
  expect(recents.get()).toEqual([])
})

it('follows the signed-in person on screen', async () => {
  const recents = create()
  recents.remember('from a')
  const Probe = () => <output>{recents.use().join()}</output>
  const view = createReactHarness()
  await view.render(<Probe />)
  const shown = () => document.querySelector('output')!.textContent
  expect(shown()).toBe('from a')
  await act(async () => signIn('b'))
  expect(shown()).toBe('')
  await act(async () => recents.remember('from b'))
  expect(shown()).toBe('from b')
  await view.cleanup()
})

it('drops stored entries it cannot use', () => {
  const stored = (state: unknown) =>
    localStorage.setItem('test-recents', JSON.stringify({ state, version: 1 }))
  const read = () =>
    createRecents({
      name: 'test-recents',
      limit: 2,
      accepts: (id) => id !== 'retired',
    }).get()
  stored({ owner: 'a:t', ids: ['retired', 'one', 3, null, 'two', 'three'] })
  expect(read()).toEqual(['one', 'two'])
  stored({ owner: 'a:t', ids: 'one' })
  expect(read()).toEqual([])
  // What the picker kept before the list had an owner.
  stored({ recent: ['one'] })
  expect(read()).toEqual([])
})

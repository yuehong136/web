import { act, useState } from 'react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { useLeaveGuard } from '../use-leave-guard'

const view = createReactHarness()
let router: ReturnType<typeof createMemoryRouter>
let guard: ReturnType<typeof useLeaveGuard>

function Editor() {
  const current = useLeaveGuard(true)
  // As in a handler of the dialog: what the last render has given it.
  const [latest] = useState(() => (value: typeof current) => (guard = value))
  latest(current)
  return <p>{current.held ? 'Asked' : 'Editing'}</p>
}

const text = () => document.querySelector('p')!.textContent
const go = (to: string | number) =>
  act(async () => void router.navigate(to as string))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  router = createMemoryRouter(
    [
      { path: '/list', element: <p>List</p> },
      { path: '/edit', element: <Editor /> },
    ],
    { initialEntries: ['/list', '/edit'] },
  )
  await view.render(<RouterProvider router={router} />)
})
afterEach(async () => {
  await view.cleanup()
  router.dispose()
  vi.unstubAllGlobals()
})

it.each([
  ['a link', '/list'],
  ['the back button', -1],
])('leaves once by %s, however often that is confirmed', async (_way, to) => {
  await go(to)
  expect(text()).toBe('Asked')
  // A double click comes before the next render, and the dialog that closes
  // says "stay" for its part.
  await act(async () => {
    guard.leave()
    guard.leave()
    guard.stay()
  })
  expect(router.state.location.pathname).toBe('/list')
  expect(text()).toBe('List')
})

it('asks again after staying, which counts once as well', async () => {
  for (const _time of [1, 2]) {
    await go('/list')
    expect(text()).toBe('Asked')
    await act(async () => {
      guard.stay()
      guard.leave()
      guard.stay()
    })
    expect(router.state.location.pathname).toBe('/edit')
    expect(text()).toBe('Editing')
  }
  await go('/list')
  await act(async () => guard.leave())
  expect(text()).toBe('List')
})

import { act } from 'react'
import { createMemoryRouter, Link, useSearchParams } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { useSearchDraft } from '../use-search-draft'

const view = createReactHarness()

function List() {
  const [params, setParams] = useSearchParams()
  const { text, setText } = useSearchDraft(params.get('q') ?? '', (q) =>
    setParams({ q }, { replace: true }),
  )
  return (
    <>
      <button onClick={() => setText('report')}>{text || 'type'}</button>
      <Link to="/agent/a1">open</Link>
    </>
  )
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
})
afterEach(async () => {
  await view.cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('does not call back a reader who opens a page before the search runs', async () => {
  const page = Promise.withResolvers<{ Component: () => string }>()
  const router = createMemoryRouter(
    [
      { path: '/agents', element: <List /> },
      { path: '/agent/:id', lazy: () => page.promise },
    ],
    { initialEntries: ['/agents'] },
  )
  await view.render(<RouterProvider router={router} />)
  const click = (selector: string) =>
    act(async () => document.querySelector<HTMLElement>(selector)!.click())
  await click('button')
  await click('a')
  expect(router.state.navigation.location?.pathname).toBe('/agent/a1')
  // The page takes longer to arrive than the pause before a search.
  await act(async () => vi.advanceTimersByTimeAsync(1000))
  await act(async () => page.resolve({ Component: () => 'the agent' }))
  await act(async () => vi.runAllTimersAsync())
  expect(router.state.location.pathname).toBe('/agent/a1')
})

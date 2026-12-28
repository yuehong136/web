import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { ROUTES } from '@/constants'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import { useHomeQuestion } from '../use-home-question'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('react-router', async (original) => ({
  ...(await original<typeof import('react-router')>()),
  useNavigate: vi.fn(() => navigate),
}))
vi.mock('../use-starting-model', () => ({ useStartingModel: () => null }))

const app = { id: 'app', name: 'App', llm_id: 'model' } as DialogApp

/** Still shows the saved conversation, as Home does until the address changes. */
function Home() {
  useHomeQuestion({
    identity: 'me',
    conversationId: 'saved',
    app,
    busy: false,
    isEmpty: false,
    draft: '',
    setDraft: () => undefined,
    startNewChat: () => undefined,
    loadView: () => Promise.resolve(),
    send: () => false,
  })
  return null
}

afterEach(() => {
  useHomeStore.setState(useHomeStore.getInitialState(), true)
})

it('leaves the saved conversation once, however often Home renders meanwhile', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  useHomeStore.getState().askQuestion({ id: 1, text: 'two', identity: 'me' })
  const root = createRoot(document.createElement('div'))
  await act(async () =>
    root.render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/home/app/saved', state: { question: 1 } },
        ]}
      >
        <Home />
      </MemoryRouter>,
    ),
  )
  expect(useNavigate).toHaveBeenCalled()
  expect(navigate).toHaveBeenCalledExactlyOnceWith(ROUTES.HOME, {
    state: { question: 1 },
    replace: true,
  })
  expect(useHomeStore.getState().question?.text).toBe('two')
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

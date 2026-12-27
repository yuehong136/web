import type { ReactNode } from 'react'
import { createMemoryRouter } from 'react-router-dom'
import { ROUTES } from '@/constants'
import { conversationRoute } from '@/lib/conversation-address'

/** The page at its real addresses. Each test mocks its own parts of it. */
export const createExploreRouter = (
  page: ReactNode,
  entry: string = ROUTES.EXPLORE,
) =>
  createMemoryRouter(
    [
      { path: conversationRoute(ROUTES.EXPLORE), element: page },
      { path: '*', element: null },
    ],
    { initialEntries: [entry] },
  )

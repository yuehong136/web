import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { ROUTES } from '@/constants'
import { conversationRoute } from '@/lib/conversation-address'
import { HomePage } from '../HomePage'

/** Home at its real addresses, and one other page to leave it for. */
export const createHomeRouter = (entry: string = ROUTES.HOME) =>
  createMemoryRouter(
    [
      { path: conversationRoute(ROUTES.HOME), element: <HomePage /> },
      { path: ROUTES.KNOWLEDGE, element: null },
    ],
    { initialEntries: [entry] },
  )

export const HomeApp = ({
  router,
  queryClient = new QueryClient(),
}: {
  router: ReturnType<typeof createHomeRouter>
  queryClient?: QueryClient
}) => (
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>
)

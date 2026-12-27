import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

/** What parts of Home expect around them: its address and the server cache. */
export function HomeFrame({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/home']}>{children}</MemoryRouter>
    </QueryClientProvider>
  )
}

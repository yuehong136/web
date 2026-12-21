import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { teams, type SharedItem } from '@/api/creative-team'
import { SharedCard } from '../shared-card'
import { data, space } from './studio-fixtures'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('keeps the issued review separate from the latest edit and only requests an advertised thumbnail', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('IntersectionObserver', undefined)
  const card: SharedItem = {
    project: data.project,
    branch: { ...data.branches[0], head: 7 },
    role: 'reviewer',
    author: 'Editorial',
    screening: {
      id: newId(),
      kind: 'review',
      title: 'Review the opening',
      number: 5,
      open: 2,
      state: 'changes',
      frames: 222,
      poster: false,
    },
  }
  const poster = vi
    .spyOn(teams, 'poster')
    .mockRejectedValue(new Error('offline'))
  const host = document.createElement('div')
  const root = createRoot(host)
  const cache = new QueryClient()
  const show = (entry: SharedItem) =>
    act(async () =>
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={cache}>
            <SharedCard entry={entry} owner={space.owner} />
          </QueryClientProvider>
        </MemoryRouter>,
      ),
    )
  try {
    const current = '?branch=' + card.branch.id + '&team=1'
    const pinned = current + '&review=' + card.screening!.id
    await show(card)
    expect(host.querySelectorAll('a')).toHaveLength(1)
    expect(host.querySelector('a')?.href).toContain(pinned)
    expect(host.querySelector('.tm-stage')?.getAttribute('data-state')).toBe(
      'changes',
    )
    expect(host.querySelector('.tm-cut-name')?.textContent).toBe(
      'Review the opening',
    )
    expect(host.querySelector('.tm-cover code')?.textContent).toBe(
      '00:00:09:06',
    )
    expect(host.querySelector('.tm-unresolved')).not.toBeNull()
    expect(poster).not.toHaveBeenCalled()
    await show({
      ...card,
      role: 'editor',
      screening: {
        ...card.screening!,
        kind: 'board',
        frames: 1,
        poster: true,
        open: 0,
      },
    })
    expect(host.querySelectorAll('a')).toHaveLength(2)
    expect(host.querySelector('.tm-open')?.getAttribute('href')).toContain(
      pinned,
    )
    expect(
      host.querySelector('.tm-enter')?.getAttribute('href')?.endsWith(current),
    ).toBe(true)
    expect(host.querySelector('.tm-cover code')).toBeNull()
    expect(host.querySelector('.tm-unresolved')).toBeNull()
    expect(poster).toHaveBeenCalledWith(
      { owner: space.owner, pid: card.project.id, bid: card.branch.id },
      card.screening!.id,
      expect.any(AbortSignal),
    )
    await show({ ...card, screening: null })
    expect(host.querySelector('.tm-cover-type')?.textContent).toBeTruthy()
    expect(host.querySelector('a')?.href).not.toContain('review=')
    expect(poster).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root.unmount())
    cache.clear()
  }
})

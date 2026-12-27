import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { teamKeys } from '@/hooks/use-team-request'
import { useBuiltinParsers } from '@/hooks/use-builtin-parsers'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options: { defaultValue: string }) =>
      options.defaultValue,
  }),
}))

it('shares runtime detection and switches workspaces without reusing their parser catalogs', async () => {
  const api = knowledgeAPI.knowledgeBase
  const runtime = vi.spyOn(api, 'backendLanguage').mockResolvedValue('go')
  const qa = { parser_id: 'qa', title: 'Questions', enabled: true }
  const book = { parser_id: 'book', title: 'Books', enabled: true }
  const load = vi
    .spyOn(api, 'builtinParsers')
    .mockResolvedValueOnce([qa, book])
    .mockResolvedValueOnce([{ ...book, enabled: false }, qa])
  const cache = new QueryClient()
  const root = createRoot(document.createElement('div'))
  const values: string[][] = []
  function Probe({ enabled = true }: { enabled?: boolean }) {
    const { options } = useBuiltinParsers(enabled)
    values.push(
      options.map((row) => row.label + (row.disabled ? ' (disabled)' : '')),
    )
    return null
  }
  const tenant = (id: string) =>
    cache.setQueryData(teamKeys.tenantInfo(), {
      tenant_id: id,
      parser_ids: 'book:' + id + ' books,qa:' + id + ' questions',
    })
  try {
    tenant('first')
    await act(async () => {
      root.render(
        <QueryClientProvider client={cache}>
          <Probe enabled={false} />
        </QueryClientProvider>,
      )
    })
    await vi.waitFor(() =>
      expect(cache.getQueryData(['backend-language'])).toBe('go'),
    )
    expect(load).not.toHaveBeenCalled()
    await act(async () => {
      root.render(
        <QueryClientProvider client={cache}>
          <Probe />
          <Probe />
        </QueryClientProvider>,
      )
    })
    await vi.waitFor(() =>
      expect(values.at(-1)).toEqual(['first questions', 'first books']),
    )
    values.length = 0
    await act(async () => {
      tenant('next')
    })
    await vi.waitFor(() =>
      expect(values.at(-1)).toEqual([
        'next books (disabled)',
        'next questions',
      ]),
    )
    expect(values.flat()).not.toContain('next books')
    expect(runtime).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledTimes(2)
  } finally {
    await act(async () => {
      root.unmount()
    })
    cache.clear()
    vi.restoreAllMocks()
  }
})

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import {
  useTemplateGroups,
  compilationKeys,
} from '@/hooks/use-knowledge-compilation'
import { GroupForm } from '../group-form'

vi.mock('@/hooks/use-llm-request', () => ({
  useLLMGroupedOptions: () => ({ options: [], knownOptions: [] }),
}))
vi.mock('@/components/models/model-select', () => ({
  ModelSelect: () => null,
}))

it('preserves saved child identities when adding a built-in to a group', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const saved = {
    id: 'saved',
    name: 'My timeline',
    kind: 'timeline',
    config: {},
  }
  const builtin = { id: 'builtin', name: 'New tree', kind: 'tree', config: {} }
  const payloads: unknown[] = []
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_, init) => {
      payloads.push(JSON.parse(String(init?.body)))
      return Response.json({ code: 0, data: {} })
    })
  const client = new QueryClient()
  client.setQueryData(compilationKeys.templates(), [
    builtin,
    { id: 'empty', kind: 'empty', name: 'Empty placeholder', config: {} },
    {
      id: 'predefined',
      kind: 'timeline',
      name: 'Another timeline',
      config: {},
    },
    { id: 'wiki', kind: 'artifacts', name: 'Wiki', config: {} },
  ])
  const done = vi.fn()
  function Editor() {
    const editor = useTemplateGroups(false)
    return (
      <GroupForm
        group={{
          id: 'group',
          name: 'Events',
          scope: 'file',
          templates: [saved],
        }}
        editor={editor}
        done={done}
      />
    )
  }
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Editor />
        </QueryClientProvider>,
      ),
    )
    const submit = () =>
      container
        .querySelector<HTMLButtonElement>('button[type="submit"]')!
        .click()
    await act(async () => submit())
    expect(container.textContent).not.toContain('Empty placeholder')
    expect(container.textContent).not.toContain('Another timeline')
    expect(
      container.querySelector<HTMLButtonElement>(
        '[role="checkbox"][aria-label="Wiki"]',
      )?.disabled,
    ).toBe(true)
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          '[role="checkbox"][aria-label="New tree"]',
        )!
        .click(),
    )
    await act(async () => submit())
    expect(payloads).toEqual([
      {
        name: 'Events',
        description: '',
        templates: [
          { ...saved, description: '' },
          { name: 'New tree', kind: 'tree', config: {}, description: '' },
        ],
      },
    ])
    expect(done).toHaveBeenCalledOnce()
  } finally {
    await act(async () => root.unmount())
    container.remove()
    fetch.mockRestore()
    client.clear()
    vi.unstubAllGlobals()
  }
})

it.each(['session_graph', 'session_essence', 'artifacts'])(
  'preserves child fields and saves the active %s options only',
  async (kind) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const wiki = kind === 'artifacts'
    const synthesis = {
      enabled: true,
      compile_kwd: kind === 'session_graph' ? 'artifact_page' : 'essence',
      example: 'Keep me',
      other: 'private',
    }
    const config = wiki
      ? { kind, example: 'Instructions\n\nPage body', global_rules: 'Keep me' }
      : { kind: 'knowledge_graph', synthesis }
    const saved = { id: 'saved', name: 'Record', kind, config }
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    })
    client.setQueryData(compilationKeys.templates(), [])
    client.setQueryData(compilationKeys.wikiPresets(), [])
    const done = vi.fn()
    const writes: unknown[] = []
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (_, init) => {
        writes.push(JSON.parse(String(init?.body)))
        return Response.json({ code: 0, data: {} })
      })
    function Editor() {
      const editor = useTemplateGroups(false)
      return (
        <GroupForm
          group={{
            id: 'group',
            scope: wiki ? 'dataset' : 'file',
            name: 'Example',
            templates: [saved],
          }}
          editor={editor}
          done={done}
        />
      )
    }
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const click = (selector: string) =>
      act(async () =>
        container.querySelector<HTMLButtonElement>(selector)!.click(),
      )
    try {
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <Editor />
          </QueryClientProvider>,
        ),
      )
      await click('button[type="submit"]')
      if (wiki) await click('button[type="submit"]')
      const toggle = '[role=checkbox]:not([aria-label])'
      const sample = () =>
        container.querySelector<HTMLTextAreaElement>(
          wiki ? 'textarea[id$="-example"]' : 'textarea[required]',
        )
      expect(sample()?.value).toBe(wiki ? 'Page body' : 'Keep me')
      await click(toggle)
      if (wiki) expect(sample()?.disabled).toBe(true)
      else expect(sample()).toBeNull()
      await click(toggle)
      expect(sample()?.value).toBe(wiki ? 'Page body' : 'Keep me')
      await click(toggle)
      await click('button[type="submit"]')
      expect(writes).toEqual([
        {
          name: 'Example',
          description: '',
          templates: [
            {
              ...saved,
              description: '',
              config: wiki
                ? { ...config, example: '' }
                : { ...config, synthesis: { ...synthesis, enabled: false } },
            },
          ],
        },
      ])
      expect(done).toHaveBeenCalledOnce()
    } finally {
      await act(async () => root.unmount())
      container.remove()
      fetch.mockRestore()
      client.clear()
      vi.unstubAllGlobals()
    }
  },
)

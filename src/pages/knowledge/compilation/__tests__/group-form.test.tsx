import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  compilationAPI,
  type CompilationGroup,
  type CompilationTemplate,
} from '@/api/knowledge-compilation'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import {
  compilationKeys,
  useTemplateGroups,
} from '@/hooks/use-knowledge-compilation'
import { setProductLanguage } from '@/locales/i18n'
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
  const builtin = {
    id: 'builtin',
    name: 'New tree',
    kind: 'tree',
    config: { raptor: { clustering_threshold: 0.3, clustering_ratio: 0.5 } },
  }
  const payloads: unknown[] = []
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_, init) => {
      payloads.push(JSON.parse(String(init?.body)))
      return Response.json({
        code: 0,
        data: { id: 'group', ...JSON.parse(String(init?.body)) },
      })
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
    { id: 'wiki', kind: 'wiki', name: 'Wiki', config: {} },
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
    const threshold = container.querySelector<HTMLInputElement>(
      'input[id$="-clustering_threshold"]',
    )!
    const ratio = container.querySelector<HTMLInputElement>(
      'input[id$="-clustering_ratio"]',
    )!
    expect(threshold.value).toBe('0.3')
    expect(ratio.value).toBe('0.5')
    const change = (value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(ratio, value)
        ratio.dispatchEvent(new Event('input', { bubbles: true }))
      })
    await change('1.2')
    expect(ratio.getAttribute('aria-invalid')).toBe('true')
    await act(async () => submit())
    expect(payloads).toHaveLength(0)
    expect(ratio.validity.rangeOverflow).toBe(true)
    await change('0')
    expect(ratio.value).toBe('0')
    await act(async () => submit())
    expect(payloads).toEqual([
      {
        name: 'Events',
        description: '',
        templates: [
          { ...saved, description: '' },
          {
            name: 'New tree',
            kind: 'tree',
            config: {
              raptor: {
                clustering_threshold: 0.3,
                clustering_ratio: 0,
                max_token: 512,
                rechunk: false,
                max_errors: 3,
              },
            },
            description: '',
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
})

it.each(['session_graph', 'session_essence', 'wiki'])(
  'preserves child fields and saves the active %s options only',
  async (kind) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const wiki = kind === 'wiki'
    const synthesis = {
      enabled: true,
      compile_kwd: kind === 'session_graph' ? 'artifact_page' : 'essence',
      example: 'Keep me',
      other: 'private',
    }
    const config = wiki
      ? {
          kind,
          instruction: 'Instructions\n\nKeep details',
          example: 'Page body',
          global_rules: 'Keep me',
        }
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
        return Response.json({
          code: 0,
          data: { id: 'group', ...JSON.parse(String(init?.body)) },
        })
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
      if (wiki) {
        await click('button[type="submit"]')
        expect(
          container
            .querySelector('[role=radio][value=entity]')
            ?.getAttribute('aria-checked'),
        ).toBe('true')
        await click('[role=radio][value=topic]')
        expect(
          container
            .querySelector('[role=radio][value=topic]')
            ?.getAttribute('aria-checked'),
        ).toBe('true')
        expect(container.querySelector('[role=status]')).not.toBeNull()
      }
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
                ? { ...config, mode: 'topic', instruction: '', example: '' }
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

describe('template field editing', () => {
  const { render, cleanup } = createReactHarness()
  let client: QueryClient
  const done = vi.fn()
  const template: CompilationTemplate = {
    id: 'stored',
    name: 'Cities',
    kind: 'knowledge_graph',
    config: {
      entity: {
        fields: [{ type: 'City', description: 'Settlement', rule: '' }],
      },
      global_rules: 'Retain locations',
    },
  }
  const group: CompilationGroup = {
    id: 'group',
    name: 'Geography',
    description: 'Places',
    scope: 'file',
    templates: [template],
  }
  function Editor({ value }: { value?: CompilationGroup }) {
    return <GroupForm group={value} editor={useTemplateGroups()} done={done} />
  }
  const mount = async (value?: CompilationGroup) =>
    render(
      <QueryClientProvider client={client}>
        <Editor value={value} />
      </QueryClientProvider>,
    )
  const until = (check: () => void) =>
    vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      check()
    })
  const click = async (element: HTMLElement) => act(async () => element.click())
  const submit = () =>
    click(document.querySelector<HTMLButtonElement>('button[type=submit]')!)
  const fill = async (
    input: HTMLInputElement | HTMLTextAreaElement,
    value: string,
  ) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(input),
        'value',
      )!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    await setProductLanguage('en-US')
    done.mockClear()
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    vi.spyOn(compilationAPI, 'groups').mockResolvedValue({
      groups: [group],
      total: 1,
    })
    vi.spyOn(compilationAPI, 'templates').mockResolvedValue([
      { ...template, id: 'builtin' },
      { id: 'summary', name: 'Outline', kind: 'tree', config: {} },
    ])
    vi.spyOn(compilationAPI, 'saveGroup').mockResolvedValue(group)
  })
  afterEach(async () => {
    await cleanup()
    client.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('uses native form submission to validate, advance and save once while pending', async () => {
    let finish!: () => void
    vi.mocked(compilationAPI.saveGroup).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve(group)
      }),
    )
    await mount(group)
    const form = document.querySelector('form')!
    const request = () => act(async () => form.requestSubmit())
    const name = form.querySelector('input')!
    await fill(name, '   ')
    await request()
    expect(document.activeElement).toBe(name)
    await fill(name, 'Updated group')
    await request()
    const child = form.querySelector<HTMLInputElement>('section input')!
    await fill(child, '  ')
    await request()
    expect(document.activeElement).toBe(child)
    expect(compilationAPI.saveGroup).not.toHaveBeenCalled()
    await fill(child, 'Ports')
    await request()
    const save = form.querySelector<HTMLButtonElement>('button[type=submit]')!
    await until(() => expect(save.disabled).toBe(true))
    await request()
    await click(save)
    expect(compilationAPI.saveGroup).toHaveBeenCalledOnce()
    expect(vi.mocked(compilationAPI.saveGroup).mock.calls[0][0]).toMatchObject({
      id: group.id,
      name: 'Updated group',
      templates: [{ id: template.id, display_name: 'Ports' }],
    })
    expect(done).not.toHaveBeenCalled()
    await act(async () => finish())
    await until(() => expect(done).toHaveBeenCalledOnce())
  })

  it('reopens stored children, focuses invalid custom fields and retries the unchanged edits', async () => {
    vi.mocked(compilationAPI.saveGroup).mockRejectedValueOnce(
      new Error('retry'),
    )
    await mount(group)
    const name = document.querySelector('input')!
    expect(name.value).toBe('Geography')
    expect(document.querySelector('textarea')!.rows).toBe(3)
    await fill(name, '   ')
    await submit()
    expect(document.activeElement).toBe(name)
    await fill(name, 'Geology')
    await submit()
    const panel = document.querySelector('details')!
    await click(panel.querySelector('summary')!)
    const add = [...panel.querySelectorAll('button')].find(
      (item) => item.textContent === 'Add field',
    )!
    await click(add)
    const [type, description, rule] =
      panel.querySelectorAll<HTMLTextAreaElement>(
        ':scope > fieldset:last-of-type textarea',
      )
    expect([type.rows, description.rows, rule.rows]).toEqual([1, 4, 10])
    expect(
      [...panel.querySelectorAll('textarea')].every((field) =>
        field.classList.contains('resize-y'),
      ),
    ).toBe(true)
    await fill(type, ' City ')
    await fill(description, 'Coastal city')
    await click(panel.querySelector('summary')!)
    await submit()
    expect(panel.open).toBe(true)
    expect(document.activeElement).toBe(type)
    expect(compilationAPI.saveGroup).not.toHaveBeenCalled()
    await fill(type, 'Coastal location')
    await fill(rule, 'Beside the ocean')
    await submit()
    await until(() =>
      expect(
        document.activeElement?.querySelector('[role="alert"]'),
      ).toBeTruthy(),
    )
    expect(done).not.toHaveBeenCalled()
    expect(type.value).toBe('Coastal location')
    await submit()
    await until(() => expect(done).toHaveBeenCalledTimes(1))
    const calls = vi.mocked(compilationAPI.saveGroup).mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[0][0]).toEqual(calls[1][0])
    expect(calls[0][0]).toMatchObject({
      id: 'group',
      name: 'Geology',
      templates: [
        {
          id: 'stored',
          config: {
            entity: {
              fields: [
                { type: 'City' },
                {
                  type: 'Coastal location',
                  description: 'Coastal city',
                  rule: 'Beside the ocean',
                },
              ],
            },
            global_rules: 'Retain locations',
          },
        },
      ],
    })
    expect(template.config.entity).toEqual({
      fields: [{ type: 'City', description: 'Settlement', rule: '' }],
    })
  })
  it('hides session-only choices, remembers edits and previews the exact public payload', async () => {
    vi.mocked(compilationAPI.templates).mockResolvedValue([
      { ...template, id: 'graph' },
      { ...template, id: 'legacy', kind: 'session_graph' },
      { ...template, id: 'legacy2', kind: 'session_essence' },
    ])
    await mount()
    await fill(document.querySelector('input')!, '  Roadmap  ')
    await submit()
    const choices = () =>
      document.querySelectorAll<HTMLElement>('[role="checkbox"]')
    await until(() => expect(choices()).toHaveLength(1))
    await click(choices()[0])
    await fill(
      document.querySelector<HTMLInputElement>('section input')!,
      'My places',
    )
    await click(choices()[0])
    await click(choices()[0])
    expect(
      document.querySelector<HTMLInputElement>('section input')!.value,
    ).toBe('My places')
    const preview = JSON.parse(
      document.querySelector('form > details pre')!.textContent!,
    )
    expect(preview).toEqual({
      name: 'Roadmap',
      description: '',
      templates: [
        {
          name: 'My places',
          config: template.config,
          description: '',
          kind: 'knowledge_graph',
        },
      ],
    })
    await submit()
    await until(() => expect(done).toHaveBeenCalledOnce())
    expect(
      vi.mocked(compilationAPI.saveGroup).mock.calls[0][0].templates[0],
    ).not.toHaveProperty('id')
  })

  it.each(['create', 'edit'])(
    'isolates entity fields by template when toggling kinds during %s',
    async (mode) => {
      const editing = mode === 'edit'
      const history: CompilationTemplate = {
        id: 'events',
        name: 'History',
        kind: 'timeline',
        config: {
          entity: {
            fields: [{ type: 'Event', description: 'Milestone', rule: '' }],
          },
          global_rules: 'Keep dates',
        },
      }
      vi.mocked(compilationAPI.templates).mockResolvedValue([
        { ...template, id: 'graph' },
        history,
      ])
      await mount(editing ? group : undefined)
      if (!editing) await fill(document.querySelector('input')!, 'World')
      await submit()
      const choice = (name: string) =>
        document.querySelector<HTMLElement>(
          '[role=checkbox][aria-label="' + name + '"]',
        )!
      const panel = (name: string) =>
        choice(name).closest('label')!.parentElement!.querySelector('details')!
      const rows = (name: string) =>
        Array.from(
          panel(name).querySelectorAll('fieldset'),
          (row) => row.querySelector('textarea')!.value,
        )
      await until(() => expect(choice('History')).toBeTruthy())
      if (!editing) await click(choice('Cities'))
      await click(choice('History'))
      const cities = panel('Cities')
      await click(cities.querySelector('summary')!)
      await click(
        Array.from(cities.querySelectorAll('button')).find(
          (button) => button.textContent === 'Add field',
        )!,
      )
      const [type, description, rule] =
        cities.querySelectorAll<HTMLTextAreaElement>(
          ':scope > fieldset:last-of-type textarea',
        )
      await fill(type, 'City')
      await fill(description, 'Harbor')
      await fill(rule, 'By the sea')
      await submit()
      expect(compilationAPI.saveGroup).not.toHaveBeenCalled()
      expect(type.getAttribute('aria-invalid')).toBe('true')
      await fill(type, 'Port')
      await click(choice('Cities'))
      const events = panel('History')
      await click(events.querySelector('summary')!)
      expect(rows('History')).toEqual(['Event'])
      await fill(
        events.querySelector(':scope > fieldset textarea')!,
        'Festival',
      )
      await click(choice('Cities'))
      expect(rows('Cities')).toEqual(['City', 'Port'])
      await click(choice('History'))
      await click(choice('History'))
      expect(rows('History')).toEqual(['Festival'])
      expect(rows('Cities')).toEqual(['City', 'Port'])
      await submit()
      await until(() => expect(done).toHaveBeenCalledOnce())
      const [payload] = vi.mocked(compilationAPI.saveGroup).mock.calls[0]
      expect(payload.templates.map(({ id, kind }) => [id, kind])).toEqual([
        [editing ? template.id : undefined, 'knowledge_graph'],
        [undefined, 'timeline'],
      ])
      expect(payload.templates.map((item) => item.config)).toEqual([
        {
          global_rules: 'Retain locations',
          entity: {
            fields: [
              { type: 'City', description: 'Settlement', rule: '' },
              { type: 'Port', description: 'Harbor', rule: 'By the sea' },
            ],
          },
        },
        {
          global_rules: 'Keep dates',
          entity: {
            fields: [{ type: 'Festival', description: 'Milestone', rule: '' }],
          },
        },
      ])
      expect(history.config.entity).toEqual({
        fields: [{ type: 'Event', description: 'Milestone', rule: '' }],
      })
    },
  )

  it('validates UTF-8 length of group and template names before submitting', async () => {
    await mount()
    const field = document.querySelector('input')!
    await fill(field, '廊'.repeat(43))
    await submit()
    expect(document.body.textContent).toContain('128 UTF-8')
    await fill(field, '廊'.repeat(42))
    await submit()
    const choice = () =>
      document.querySelector<HTMLElement>('[role="checkbox"]')
    await until(() => expect(choice()).not.toBeNull())
    await click(choice()!)
    await fill(
      document.querySelector<HTMLInputElement>('section input')!,
      '廊'.repeat(43),
    )
    await submit()
    expect(document.body.textContent).toContain('128 UTF-8')
    expect(compilationAPI.saveGroup).not.toHaveBeenCalled()
  })

  it('names new templates without overwriting earlier edits or the cached choices', async () => {
    const long = '城'.repeat(42)
    const builtins: CompilationTemplate[] = [
      { ...template, id: 'graph', display_name: ' ', name: '' },
      { id: 'tree', name: long, kind: 'tree', config: {} },
    ]
    vi.mocked(compilationAPI.templates).mockResolvedValue(builtins)
    await mount()
    await fill(document.querySelector('input')!, 'Places')
    await submit()
    const choices = () =>
      document.querySelectorAll<HTMLElement>('[role="checkbox"]')
    const names = () =>
      document.querySelectorAll<HTMLInputElement>(
        'section input[maxlength="128"]',
      )
    await until(() => expect(choices()).toHaveLength(2))
    await click(choices()[0])
    expect(names()[0].value).toBe('Knowledge graph')
    await fill(names()[0], long)
    await click(choices()[1])
    expect(names()[0].value).toBe(long)
    expect(names()[1].value).toBe(long + ' 2')
    expect(new TextEncoder().encode(names()[1].value)).toHaveLength(128)
    await submit()
    await until(() => expect(done).toHaveBeenCalledTimes(1))
    const saved = vi.mocked(compilationAPI.saveGroup).mock.calls[0][0]
    expect(saved.templates.map((child) => child.display_name)).toEqual([
      long,
      long + ' 2',
    ])
    expect(builtins[0].display_name).toBe(' ')
    expect(builtins[1].name).toBe(long)
  })

  it('blocks duplicate template names, accepts a new custom name and does not persist choice IDs', async () => {
    await mount()
    await fill(document.querySelector('input')!, 'Fresh')
    await submit()
    const chosen = (name: string) =>
      document.querySelector<HTMLElement>(
        '[role="checkbox"][aria-label="' + name + '"]',
      )
    await until(() => expect(chosen('Cities')).toBeTruthy())
    await click(chosen('Cities')!)
    await click(chosen('Outline')!)
    const [first, second] = document.querySelectorAll<HTMLInputElement>(
      'section input[maxlength="128"]',
    )
    await fill(second, ' Cities  ')
    await submit()
    expect(document.activeElement).toBe(first)
    expect(compilationAPI.saveGroup).not.toHaveBeenCalled()
    await fill(second, 'Summary')
    await submit()
    await until(() => expect(done).toHaveBeenCalledTimes(1))
    const saved = vi.mocked(compilationAPI.saveGroup).mock.calls[0][0]
    expect(saved.templates.every((child) => !('id' in child))).toBe(true)
    expect(saved.templates[1].display_name).toBe('Summary')
  })
  it('leaves stored names and rules untouched when editing is cancelled', async () => {
    await mount(group)
    await submit()
    await fill(
      document.querySelector<HTMLInputElement>(
        'section input[maxlength="128"]',
      )!,
      'Changed',
    )
    await click(
      [...document.querySelectorAll('button')].find(
        (item) => item.textContent === 'Cancel',
      )!,
    )
    expect(done).toHaveBeenCalledOnce()
    expect(compilationAPI.saveGroup).not.toHaveBeenCalled()
    expect(template.name).toBe('Cities')
  })
})

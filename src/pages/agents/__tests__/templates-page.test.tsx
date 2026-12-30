import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, MemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { countFlowNodes } from '@/lib/agent'
import { changeLanguage } from '@/locales/i18n'
import type { AgentTemplate } from '@/types/agent'
import { ModelOwner } from '@/hooks/model-owner'
import { TemplateDialog } from '../components/template-dialog'
import { templateContents } from '../template-contents'
import AgentTemplatesPage from '../templates'

const mock = vi.hoisted(() => ({
  templates: [] as unknown[],
  setAgent: vi.fn(),
  disabled: false,
  failed: false,
  retry: vi.fn(),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({
    myLLMs: {
      Fixture: {
        tags: '',
        llm: [
          {
            id: 'a'.repeat(32),
            type: 'chat',
            name: 'Fixture reader',
            is_tools: true,
            available: !mock.disabled,
          },
          {
            id: 'b'.repeat(32),
            type: 'chat',
            name: 'No tools',
            is_tools: false,
          },
          { id: 'c'.repeat(32), type: 'chat', name: 'Disabled', status: '0' },
          { type: 'chat', name: 'Name only', is_tools: true },
        ],
      },
    },
    isLoading: false,
    isError: mock.failed,
    refetch: mock.retry,
  }),
}))
vi.mock('@/hooks/use-agent-request', () => ({
  useFetchAgentTemplates: () => ({
    data: mock.templates,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useSetAgent: () => ({ setAgent: mock.setAgent, isLoading: false }),
}))

const step = (
  id: string,
  label: string,
  x: number,
  form: Record<string, unknown> = {},
  name = id,
) => ({
  id,
  type: 'ragNode',
  position: { x, y: 0 },
  data: { label, name, form },
})
const dsl = {
  graph: {
    nodes: [
      step('Agent:one', 'Agent', 600, {
        llm_id: '',
        tools: [
          {
            component_name: 'TavilySearch',
            name: 'x',
            params: { api_key: '' },
          },
        ],
      }),
      step('begin', 'Begin', 0),
      step('Retrieval:one', 'Retrieval', 300, { dataset_ids: [] }, 'Handbook'),
      step('Note:one', 'Note', 900),
    ],
    edges: [
      { id: 'a', source: 'begin', target: 'Retrieval:one' },
      { id: 'b', source: 'Retrieval:one', target: 'Agent:one' },
      { id: 'c', source: 'Agent:one', target: 'Note:one' },
    ],
  },
}
const template = (id: string, title: string, type: string, extra = {}) =>
  ({
    id,
    title: { en: title },
    description: { en: `${title} for the team` },
    canvas_type: type,
    canvas_category: 'agent_canvas',
    ...extra,
  }) as unknown as AgentTemplate
const desk = template('desk', 'Help desk', 'Customer Support', {
  avatar: 'data:image/png;base64,AA',
  dsl,
})

let root: Root
let container: HTMLDivElement
let nativeDialog: ReturnType<typeof stubNativeDialog>
const settle = (ms = 20) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
const click = (element: Element | null | undefined) =>
  act(async () => (element as HTMLElement).click())
/** Without the cards that are still moving out. */
const names = () =>
  [...container.querySelectorAll('[data-slot="resource-card"]')]
    .filter((card) => !card.closest('[inert]'))
    .map((card) => card.querySelector('button')?.textContent)
const category = (label: string) =>
  [...container.querySelectorAll('button')].find((button) =>
    button.textContent?.startsWith(label),
  )
async function render(address = '/agent-templates') {
  const router = createMemoryRouter(
    [
      { path: '/agent-templates', element: <AgentTemplatesPage /> },
      { path: '*', element: <h1>Editor</h1> },
    ],
    { initialEntries: [address] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
  await settle()
  return router
}

beforeEach(async () => {
  nativeDialog = stubNativeDialog()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: false }),
  )
  mock.disabled = false
  mock.failed = false
  mock.retry.mockReset()
  mock.templates = [
    desk,
    template('stock', 'Stock research', 'Recommended'),
    template('trip', 'Trip planner', 'Consumer App'),
  ]
  mock.setAgent.mockReset()
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  nativeDialog.restore()
})

it('reads what a template contains from its canvas', () => {
  const { steps, links, needs } = templateContents(desk)
  // In the order they are drawn, without the notes; as many as the card says.
  expect(steps.map(({ id }) => id)).toEqual([
    'begin',
    'Retrieval:one',
    'Agent:one',
  ])
  expect(steps).toHaveLength(countFlowNodes(desk))
  expect(steps.map(({ x, y }) => [x, y])).toEqual([
    [0, 50],
    [50, 50],
    [100, 50],
  ])
  expect(steps[2].tools).toEqual(['TavilySearch'])
  expect(links.map(({ from, to }) => [from.id, to.id])).toEqual([
    ['begin', 'Retrieval:one'],
    ['Retrieval:one', 'Agent:one'],
  ])
  expect(needs).toEqual({
    models: 1,
    datasets: ['Handbook'],
    keys: ['TavilySearch'],
  })
  expect(templateContents(template('x', 'Empty', 'Agent')).steps).toEqual([])
})

it('keeps the category and the search in the address', async () => {
  const router = await render('/agent-templates?category=customersupport')
  expect(names()).toEqual(['Help desk'])
  await click(category('All templates'))
  expect(router.state.location.search).toBe('')
  expect(names()).toHaveLength(3)
  const search =
    container.querySelector<HTMLInputElement>('input[type=search]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search, 'trip')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await settle(350)
  expect(router.state.location.search).toBe('?q=trip')
  expect(names()).toEqual(['Trip planner'])
  await act(async () => router.navigate('/agent-templates?category=gone'))
  expect(names()).toHaveLength(3)
})

it('requires an explicit active tool model and keeps it for retry without editing the source', async () => {
  mock.setAgent
    .mockRejectedValueOnce(new Error('private-trace'))
    .mockResolvedValue({ id: 'new' })
  const router = await render()
  await click(
    container.querySelector('[data-slot="resource-card"] button[aria-label]') ??
      [...container.querySelectorAll('button')].find(
        (button) => button.textContent === 'Help desk',
      ),
  )
  await settle()
  const dialog = document.querySelector('dialog')!
  expect(dialog.querySelectorAll('.template-steps li')).toHaveLength(3)
  expect(dialog.textContent).toContain('Handbook')
  expect(dialog.textContent).toContain('Tavily')
  expect(mock.setAgent).not.toHaveBeenCalled()
  const name = dialog.querySelector<HTMLInputElement>('#template-name')!
  expect(name.value).toBe('Help desk')
  expect(document.activeElement).toBe(name)

  const submit = () =>
    act(async () =>
      name.form!.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      ),
    )
  await submit()
  await settle()
  expect(mock.setAgent).not.toHaveBeenCalled()
  const picker = dialog.querySelector('button[aria-label="Chat model"]')
  expect(picker).not.toBeNull()
  await click(picker)
  await settle()
  const option = [...document.querySelectorAll('[role="option"]')].find(
    (item) => item.textContent?.includes('Fixture reader'),
  )
  expect(document.body.textContent).not.toMatch(/No tools|Disabled|Name only/)
  await click(option)
  await settle()
  await submit()
  await settle()
  expect(
    dialog.querySelector('[data-slot="create-error"]')?.textContent,
  ).toContain('what you filled in is kept')
  expect(dialog.textContent).not.toContain('private-trace')
  await submit()
  await settle()
  expect(mock.setAgent).toHaveBeenLastCalledWith({
    title: 'Help desk',
    canvas_category: 'agent_canvas',
    avatar: 'data:image/png;base64,AA',
    description: 'Help desk for the team',
    dsl: expect.objectContaining({
      graph: expect.objectContaining({
        nodes: expect.arrayContaining([
          expect.objectContaining({
            id: 'Agent:one',
            data: expect.objectContaining({
              form: expect.objectContaining({ llm_id: 'a'.repeat(32) }),
            }),
          }),
        ]),
      }),
    }),
  })
  expect(dsl.graph.nodes[0].data.form.llm_id).toBe('')
  expect(router.state.location.pathname).not.toBe('/agent-templates')
})

it('rejects stale selections after inventory, owner and template changes, and supports retry', async () => {
  const close = vi.fn()
  const redraw = async (owner = 'one', id = 'desk') => {
    const entry = (
      <ModelOwner.Provider value={owner}>
        <TemplateDialog template={{ ...desk, id }} onClose={close} />
      </ModelOwner.Provider>
    )
    await act(async () => root.render(<MemoryRouter>{entry}</MemoryRouter>))
    await settle()
  }
  const trigger = () =>
    document.querySelector<HTMLButtonElement>(
      'button[aria-label="Chat model"]',
    )!
  const submit = () =>
    document.querySelector<HTMLButtonElement>('dialog button[type="submit"]')!
  const select = async () => {
    await click(trigger())
    await settle()
    await click(
      [...document.querySelectorAll('[role="option"]')].find((item) =>
        item.textContent?.includes('Fixture reader'),
      ),
    )
    await settle()
    expect(submit().disabled).toBe(false)
  }
  mock.failed = true
  await redraw()
  expect(submit().disabled).toBe(true)
  await click(document.querySelector('dialog [role="alert"] button'))
  expect(mock.retry).toHaveBeenCalledOnce()
  mock.failed = false
  await redraw()
  await select()
  mock.disabled = true
  await redraw()
  expect(submit().disabled).toBe(true)
  await click(submit())
  mock.disabled = false
  await redraw('two')
  expect(submit().disabled).toBe(true)
  expect(trigger().textContent).not.toContain('Fixture reader')
  await select()
  await redraw('two', 'another')
  expect(submit().disabled).toBe(true)
  expect(trigger().textContent).not.toContain('Fixture reader')
  expect(mock.setAgent).not.toHaveBeenCalled()
  expect(close).not.toHaveBeenCalled()
})

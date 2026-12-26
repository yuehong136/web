import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { knowledgeAPI } from '@/api/knowledge'
import { setProductLanguage } from '@/locales/i18n'
import type { Document, KnowledgeGraph } from '@/types/api'
import type { ForceGraph } from '../components/force-graph'
import { GraphExplorer } from '../components/graph-explorer'

/** jsdom has no canvas: the picture is a list of what it was asked to show. */
type Picture = Parameters<typeof ForceGraph>[0]
let picture: Picture
vi.mock('../components/force-graph', () => ({
  ForceGraph: (props: Picture) => {
    picture = props
    return <canvas aria-label={props.label} />
  },
}))

const node = (
  id: string,
  type: string,
  properties: Record<string, unknown> = {},
) => ({ id, label: id, type, properties })
const edge = (
  source: string,
  target: string,
  properties: Record<string, unknown> = {},
) => ({ id: `${source}>${target}`, source, target, label: '', properties })

const graph: KnowledgeGraph = {
  nodes: [
    node('Alpha', 'PERSON', {
      description: 'Leads the team.<SEP>Wrote the paper.',
      source_id: ['doc-1', 'doc-gone'],
    }),
    node('Beta', 'ORGANIZATION'),
    node('Gamma', 'ORGANIZATION'),
    node('Delta', 'EVENT'),
  ],
  edges: [
    edge('Alpha', 'Beta', {
      keywords: ['founded'],
      description: 'Alpha founded Beta.',
    }),
    edge('Gamma', 'Alpha', { keywords: ['employs'] }),
  ],
}

let root: Root
let container: HTMLDivElement
/** The row the list scrolled to last. */
let shown: string | null
let listByIds: ReturnType<typeof vi.spyOn>

const render = (data: KnowledgeGraph = graph) =>
  act(async () =>
    root.render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <MemoryRouter>
          <GraphExplorer data={data} knowledgeBaseId="kb" />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }))
  shown = null
  Element.prototype.scrollIntoView = function (this: HTMLElement) {
    shown = this.dataset.entity ?? this.closest('tr')?.textContent ?? null
  }
  await setProductLanguage('en-US')
  listByIds = vi
    .spyOn(knowledgeAPI.document, 'listByIds')
    .mockResolvedValue([{ id: 'doc-1', name: 'report.pdf' } as Document])
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const named = <T extends HTMLElement = HTMLButtonElement>(
  name: string | RegExp,
  selector = 'button, a',
) => {
  const found = [...container.querySelectorAll<T>(selector)].find((element) => {
    const text =
      element.getAttribute('aria-label') ?? element.textContent?.trim() ?? ''
    return typeof name === 'string' ? text === name : name.test(text)
  })
  if (!found) throw new Error(`Nothing is called ${name}`)
  return found
}
const click = (element: HTMLElement) => act(async () => element.click())
const press = async (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  })
  await act(async () => {
    ;(document.activeElement ?? document.body).dispatchEvent(event)
  })
  return event
}
const search = () =>
  container.querySelector<HTMLInputElement>('[role=combobox]')!
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(search(), text)
    search().dispatchEvent(new Event('input', { bubbles: true }))
  })
const options = () =>
  [...container.querySelectorAll('[role=option]')].map((option) =>
    option.textContent!.trim(),
  )
const details = () => container.querySelector<HTMLElement>('.kg-detail')
const rows = () =>
  [...container.querySelectorAll<HTMLElement>('[data-entity]')].map(
    ({ dataset }) => dataset.entity,
  )

it('finds an entity from the keyboard and reads it out next', async () => {
  await render()
  const slash = await press('/')
  expect(slash.defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(search())
  // Without a query: where one could start.
  expect(options()[0]).toMatch(/^Alpha/)

  await type('gam')
  expect(options()).toEqual([expect.stringMatching(/^Gamma/)])
  await press('Enter')
  expect(picture.selection).toEqual({ type: 'node', id: 'Gamma' })
  expect(details()!.contains(document.activeElement)).toBe(true)
  expect(details()!.querySelector('h2')!.textContent).toBe('Gamma')
  expect(search().value).toBe('')
})

it('takes Ctrl+F in the graph and leaves a slash in a field alone', async () => {
  await render()
  await act(async () =>
    container
      .querySelector('canvas')!
      .dispatchEvent(new Event('pointerdown', { bubbles: true })),
  )
  expect((await press('f', { ctrlKey: true })).defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(search())
  expect((await press('/')).defaultPrevented).toBe(false)
})

it('says where else a missing entity may be only if the graph is cut off', async () => {
  await render()
  await act(async () => search().focus())
  await type('nothing')
  expect(container.textContent).toContain('No entity name contains')
  expect(container.textContent).not.toContain('may be larger')

  await render({
    nodes: Array.from({ length: 256 }, (_, i) => node(`n${i}`, 'PERSON')),
    edges: [],
  })
  expect(container.textContent).toContain('The whole graph may be larger')
  await type('nothing')
  expect(container.textContent).toContain('that is not shown')
})

it('counts the types and hides one, along with what is selected of it', async () => {
  await render()
  const organizations = named('Organization, 2 entities')
  expect(organizations.getAttribute('aria-pressed')).toBe('true')
  await act(async () => picture.onNodeClick('Beta'))
  await click(organizations)
  expect(organizations.getAttribute('aria-pressed')).toBe('false')
  expect([...picture.hiddenTypes!]).toEqual(['ORGANIZATION'])
  expect(details()).toBeNull()

  // Going to an entity of a hidden type shows the type again.
  await act(async () => picture.onNodeClick('Alpha'))
  await click(named(/Beta$/, '.kg-relation-target'))
  expect(picture.selection).toEqual({ type: 'node', id: 'Beta' })
  expect(picture.hiddenTypes!.size).toBe(0)
})

it('counts no hidden type that a newer graph has lost', async () => {
  await render()
  await click(named('Event, 1 entity'))
  expect(container.textContent).toContain('2 of 3 types')
  await render({
    ...graph,
    nodes: graph.nodes.filter(({ type }) => type !== 'EVENT'),
  })
  expect(picture.hiddenTypes!.size).toBe(0)
  expect(container.textContent).toContain('2 types')
  expect(container.textContent).not.toContain(' of ')
})

it('reads relations from the side of the entity and leads along them', async () => {
  await render()
  await act(async () => picture.onNodeClick('Alpha'))
  const relations = [...details()!.querySelectorAll('.kg-relation')].map(
    (row) => row.textContent,
  )
  expect(relations).toEqual([
    expect.stringMatching(/^To\s*Beta\s*foundedAlpha founded Beta\.$/),
    expect.stringMatching(/^From\s*Gamma\s*employs$/),
  ])
  expect(
    [...details()!.querySelectorAll('p')].map((p) => p.textContent),
  ).toEqual(expect.arrayContaining(['Leads the team.', 'Wrote the paper.']))

  await click(named('View the relation with “Beta”'))
  expect(picture.selection).toEqual({ type: 'edge', id: 'Alpha>Beta' })
  expect(details()!.querySelector('h2')!.textContent).toBe('founded')
  // The title names the relation, nothing below repeats it.
  expect(details()!.textContent!.match(/founded(?! Beta)/g)).toHaveLength(1)
  await click(named(/^Beta/, '.kg-detail button'))
  expect(picture.selection).toEqual({ type: 'node', id: 'Beta' })
  await click(named('Back to the previous item'))
  await click(named('Back to the previous item'))
  expect(picture.selection).toEqual({ type: 'node', id: 'Alpha' })
  expect(() => named('Back to the previous item')).toThrow()
})

it('claims no direction where the graph has none', async () => {
  await render({ ...graph, directed: false })
  await act(async () => picture.onNodeClick('Alpha'))
  for (const row of details()!.querySelectorAll('.kg-relation'))
    expect(row.textContent).toMatch(/^Related to/)
})

it('names the source documents and never shows an ID for a missing one', async () => {
  await render()
  await act(async () => picture.onNodeClick('Alpha'))
  await vi.waitFor(() =>
    act(async () => expect(details()!.textContent).toContain('report.pdf')),
  )
  expect(listByIds).toHaveBeenCalledWith('kb', ['doc-1', 'doc-gone'])
  expect(
    named<HTMLAnchorElement>(/report\.pdf$/, 'a').getAttribute('href'),
  ).toBe('/knowledge/kb/documents/doc-1/chunks')
  expect(details()!.textContent).toContain(
    '1 document was deleted or is not available to you',
  )
  expect(details()!.textContent).not.toContain('doc-gone')
})

it('offers another try when the documents cannot be read', async () => {
  listByIds.mockRejectedValueOnce(new Error('offline'))
  await render()
  await act(async () => picture.onNodeClick('Alpha'))
  await vi.waitFor(() =>
    act(async () => expect(details()!.textContent).toContain('Could not load')),
  )
  await click(named('Retry'))
  await vi.waitFor(() =>
    act(async () => expect(details()!.textContent).toContain('report.pdf')),
  )
})

it('lists the entities for the keyboard, in step with the graph', async () => {
  await render()
  await click(named('Open the entity list'))
  expect(rows()).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta'])
  const header = () => container.querySelector('th[aria-sort="descending"]')
  expect(header()!.textContent).toBe('Relations')
  await click(named('Name'))
  expect(rows()).toEqual(['Alpha', 'Beta', 'Delta', 'Gamma'])
  await click(named('Name'))
  expect(rows()).toEqual(['Gamma', 'Delta', 'Beta', 'Alpha'])

  // One stop for Tab, the arrow keys move inside.
  const stops = () => [
    ...container.querySelectorAll<HTMLElement>('[data-entity][tabindex="0"]'),
  ]
  expect(stops()).toHaveLength(1)
  await act(async () => stops()[0].focus())
  await press('ArrowDown')
  await press('End')
  await press('ArrowUp')
  expect((document.activeElement as HTMLElement).dataset.entity).toBe('Beta')
  expect(stops()).toEqual([document.activeElement])

  await click(document.activeElement as HTMLElement)
  expect(picture.selection).toEqual({ type: 'node', id: 'Beta' })
  expect(details()!.contains(document.activeElement)).toBe(true)
  await press('Escape')
  expect(details()).toBeNull()
  expect((document.activeElement as HTMLElement).dataset.entity).toBe('Beta')

  // A click in the graph marks the row and brings it into view.
  await act(async () => picture.onNodeClick('Delta'))
  expect(shown).toContain('Delta')
  expect(
    container.querySelector<HTMLElement>('[aria-current]')!.dataset.entity,
  ).toBe('Delta')
})

it('sorts the names anew when the language changes', async () => {
  await render({
    nodes: ['Beta', '张三', '阿里'].map((name) => node(name, 'PERSON')),
    edges: [],
  })
  await click(named('Open the entity list'))
  await click(named('Name'))
  expect(rows()).toEqual(['Beta', '张三', '阿里'])
  await act(async () => setProductLanguage('zh-CN'))
  expect(rows()).toEqual(['阿里', '张三', 'Beta'])
})

it('calls an entity without a name something, wherever it shows', async () => {
  await render({
    nodes: [
      node('Alpha', 'PERSON'),
      node('', 'EVENT'),
      { ...node('blank', 'EVENT'), label: '  ' },
    ],
    edges: [edge('Alpha', '')],
  })
  expect(picture.data.nodes.map(({ label }) => label)).toEqual([
    'Alpha',
    'Unnamed entity',
    'Unnamed entity',
  ])
  await click(named('Open the entity list'))
  const row = container.querySelector<HTMLElement>('[data-entity=blank]')!
  expect(row.textContent).toContain('Unnamed entity')
  await press('/')
  await type('unnamed')
  expect(options()).toHaveLength(2)
  await press('Enter')
  expect(picture.selection).toEqual({ type: 'node', id: '' })
  expect(details()!.querySelector('h2')!.textContent).toBe('Unnamed entity')
  // The other end of a relation is one of the places as well.
  await act(async () => picture.onNodeClick('Alpha'))
  expect(details()!.textContent).toContain('Unnamed entity')
})

it('closes the search, the details and the list one Escape at a time', async () => {
  await render()
  await click(named('Open the entity list'))
  await act(async () => picture.onNodeClick('Delta'))
  await press('/')
  await type('al')
  await press('Escape')
  expect(search().value).toBe('')
  expect(details()).not.toBeNull()
  await press('Escape')
  expect(details()).not.toBeNull()
  await press('Escape')
  expect(details()).toBeNull()
  expect(rows()).toHaveLength(4)
  await press('Escape')
  expect(rows()).toHaveLength(0)
})

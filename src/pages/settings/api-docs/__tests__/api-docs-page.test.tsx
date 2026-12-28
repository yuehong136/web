// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/lib/query-client'
import { setProductLanguage } from '@/locales/i18n'
import { descriptionBody } from '../doc-markdown'
import { ApiDocsPage } from '../api-docs-page'
import { groupEndpoints, resolveBaseUrl, schemaType } from '../api-schema'
import { SAMPLE_LANGUAGES } from '../request-samples'
import { useSampleLanguage } from '../sample-language'
import type { OpenAPISpec } from '@/types/api'

const spec: OpenAPISpec = {
  openapi: '3.0.0',
  info: { title: 'Workspace API', version: '2.1' },
  paths: {
    '/api/v1/chats': {
      get: {
        operationId: 'list_chats',
        summary: 'List chats',
        tags: ['chat'],
        description: 'Returns **all** chats. <img src=x onerror="alert(1)">',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer' } },
        ],
      },
      post: {
        operationId: 'create_chat',
        summary: 'Create chat',
        tags: ['chat'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Chat' },
              example: { name: "it's" },
            },
          },
        },
        responses: { '200': { description: 'Created' } },
      },
    },
    '/api/v1/datasets': {
      get: {
        operationId: 'list_datasets',
        summary: 'List datasets',
        tags: ['dataset'],
      },
    },
  },
  components: {
    schemas: {
      Chat: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', description: 'Chat name' },
          tags: { type: 'array', items: { $ref: '#/components/schemas/Tag' } },
        },
      },
      Tag: { type: 'string' },
    },
  },
}

const mocks = vi.hoisted(() => ({ load: vi.fn() }))
vi.mock('@/pages/settings/api-documentation-data', async (original) => ({
  ...(await original<
    typeof import('@/pages/settings/api-documentation-data')
  >()),
  loadApiSpecification: mocks.load,
}))
vi.mock('@/hooks/use-environment-request', () => {
  const resolver = {
    currentEnvironment: { base_url: 'https://api.test/' },
    selectEnvironment: () => {},
    getVariableMap: () => ({}),
    resolveText: (text: string) => text,
  }
  return { useEnvironmentResolver: () => resolver }
})
vi.mock('@/components/environment', () => ({
  ModernEnvironmentSelector: () => null,
  NewEnvironmentManager: () => null,
}))

let root: Root
let container: HTMLDivElement
const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const render = async (hash = '') => {
  const router = createMemoryRouter(
    [{ path: '/settings/api/docs', element: <ApiDocsPage /> }],
    { initialEntries: [{ pathname: '/settings/api/docs', hash }] },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
  for (let i = 0; i < 20 && !container.querySelector('[data-api-section]'); i++)
    await flush()
  return router
}

beforeEach(async () => {
  useSampleLanguage.setState({ language: 'curl' })
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  mocks.load.mockResolvedValue({ spec, source: 'static' })
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.clearAllMocks()
})

it('lists every endpoint in the contents and renders the document beside it', async () => {
  await render()
  const toc = container.querySelector('nav[aria-label="API contents"]')!
  expect(
    Array.from(toc.querySelectorAll('a')).map((link) => link.textContent),
  ).toEqual(['GETList chats', 'POSTCreate chat', 'GETList datasets'])
  expect(toc.textContent).toContain('Chat')
  expect(toc.textContent).toContain('Datasets')
  expect(container.querySelectorAll('[data-api-section]')).toHaveLength(3)
  expect(container.textContent).toContain('https://api.test/api/v1/chats')
  expect(container.textContent).toContain('Bundled copy')
  // No request runner: the docs only describe requests.
  expect(
    Array.from(container.querySelectorAll('button')).map((b) => b.textContent),
  ).not.toContain('Run')
})

it('renders descriptions as Markdown with raw HTML shown as text', async () => {
  await render()
  const section = container.querySelector('#api-list_chats')!
  for (let i = 0; i < 50 && !section.querySelector('strong'); i++) await flush()
  expect(section.querySelector('strong')?.textContent).toBe('all')
  expect(section.querySelector('img')).toBeNull()
  expect(section.textContent).toContain('<img src=x onerror="alert(1)">')
})

it('scrolls to an endpoint from the contents and marks it current', async () => {
  const router = await render()
  const target = container.querySelector<HTMLElement>('#api-list_datasets')!
  target.scrollIntoView = vi.fn()
  const link = container.querySelector<HTMLAnchorElement>(
    'nav a[href="/settings/api/docs#api-list_datasets"]',
  )!
  await act(async () => link.click())
  expect(target.scrollIntoView).toHaveBeenCalledOnce()
  expect(link.getAttribute('aria-current')).toBe('location')
  // The address names the entry, so it can be shared, and going back works.
  expect(router.state.location.hash).toBe('#api-list_datasets')
  expect(
    target
      .querySelector('a[aria-label="Link to List datasets"]')
      ?.getAttribute('href'),
  ).toBe('/settings/api/docs#api-list_datasets')
})

it('opens at the entry its address names once the document is there', async () => {
  const scrolled: string[] = []
  const original = HTMLElement.prototype.scrollIntoView
  HTMLElement.prototype.scrollIntoView = function () {
    if (this.id) scrolled.push(this.id)
  }
  try {
    await render('#api-create_chat')
    expect(scrolled).toEqual(['api-create_chat'])
    expect(
      container.querySelector('nav a[aria-current="location"]')?.textContent,
    ).toBe('POSTCreate chat')
  } finally {
    HTMLElement.prototype.scrollIntoView = original
  }
})

it('keeps the last entry marked where the document cannot scroll further', async () => {
  let report: (id: string) => void = () => {}
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        report = (id) =>
          callback(
            [
              {
                isIntersecting: true,
                target: document.getElementById(id)!,
                boundingClientRect: { top: 0 },
              } as unknown as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          )
      }
      observe() {}
      disconnect() {}
    },
  )
  const original = HTMLElement.prototype.scrollIntoView
  HTMLElement.prototype.scrollIntoView = () => {}
  try {
    await render('#api-list_datasets')
    const current = () =>
      container.querySelector('nav a[aria-current="location"]')?.textContent
    const scroller = container.querySelector('[data-scroll-root="api-docs"]')!
    // The entry above it is the one near the top of the document.
    await act(async () => report('api-create_chat'))
    expect(current()).toBe('GETList datasets')
    // Away from the end, the document decides again.
    Object.defineProperty(scroller, 'scrollHeight', { value: 2000 })
    await act(async () => report('api-create_chat'))
    expect(current()).toBe('POSTCreate chat')
  } finally {
    HTMLElement.prototype.scrollIntoView = original
    vi.unstubAllGlobals()
  }
})

it('shows every sample in the language chosen last', async () => {
  await render()
  const samples = () =>
    Array.from(container.querySelectorAll('.api-sample pre')).map(
      (sample) => sample.textContent,
    )
  expect(samples()[1]).toContain(`-d '{"name":"it'\\''s"}'`)
  const python = Array.from(
    container.querySelectorAll<HTMLElement>('[role="radio"]'),
  ).find((option) => option.textContent === SAMPLE_LANGUAGES.python.label)!
  await act(async () => python.click())
  expect(samples()).toHaveLength(3)
  for (const sample of samples()) expect(sample).toContain('import requests')
  expect(localStorage.getItem('api-docs-sample-language')).toContain('python')
})

it('filters the contents and the document together', async () => {
  await render()
  const search = container.querySelector<HTMLInputElement>(
    'input[aria-label="Search endpoints"]',
  )!
  await act(async () => {
    const { set } = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!
    set!.call(search, 'dataset')
    search.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.querySelectorAll('[data-api-section]')).toHaveLength(1)
  expect(container.querySelectorAll('nav a')).toHaveLength(1)
})

it('explains a fallback to the bundled copy with fixed wording', async () => {
  mocks.load.mockResolvedValue({
    spec,
    source: 'static',
    warning: 'dynamic-fallback',
  })
  await render()
  expect(container.textContent).toContain(
    'The live specification could not be loaded, so the bundled copy is shown.',
  )
  expect(container.textContent).not.toContain('dynamic-fallback')
})

it('resolves schema references and groups by tag', () => {
  expect(
    schemaType(spec, {
      type: 'array',
      items: { $ref: '#/components/schemas/Tag' },
    }),
  ).toBe('array<string>')
  expect(schemaType(spec, { $ref: '#/components/schemas/Missing' })).toBe(
    'Missing',
  )
  const loop: OpenAPISpec = {
    ...spec,
    components: { schemas: { A: { $ref: '#/components/schemas/A' } } },
  }
  expect(schemaType(loop, { $ref: '#/components/schemas/A' })).toBe('A')
  expect(
    groupEndpoints(
      [
        { id: 'a', summary: 'A', method: 'GET', path: '/a' },
        { id: 'b', summary: 'B', method: 'GET', path: '/b', tags: ['x'] },
      ],
      '',
      'Other',
    ).map((group) => group.tag),
  ).toEqual(['Other', 'x'])
  expect(
    resolveBaseUrl(undefined, { BASE_URL: 'https://v/' }, 'https://o'),
  ).toBe('https://v')
  expect(resolveBaseUrl(undefined, {}, 'https://o')).toBe('https://o')
})

it('keeps prose rules, unclosed metadata and code examples verbatim', () => {
  for (const text of [
    '---\nTerms of use\n---\nDescription',
    '---\ntitle: Missing',
    'Header\n---\ntitle: Inside\n---',
    '~~~\n---\ntitle: Example\n---\n~~~',
  ]) {
    expect(descriptionBody(text)).toBe(text)
  }
  expect(descriptionBody('---\n# metadata\ntitle: Title\n---\nBody\n---')).toBe(
    'Body\n---',
  )
})

it.each(['static', 'dynamic'])(
  'cleans a %s description without changing the spec, raw HTML or link policy',
  async (source) => {
    const copy = structuredClone(spec)
    const description =
      '---\r\ntitle: Private title\r\n---\r\n[OK](https://docs.example.com) [blocked](javascript:bad) <img src=x>'
    copy.paths['/api/v1/chats'].get!.description = description
    mocks.load.mockResolvedValue({ spec: copy, source })
    await render()
    const section = container.querySelector('#api-list_chats')!
    for (let i = 0; i < 50 && !section.querySelector('a[target]'); i++)
      await flush()
    expect(section.textContent).not.toContain('Private title')
    expect(section.textContent).toContain('<img src=x>')
    expect(section.querySelector('img')).toBeNull()
    expect(
      Array.from(section.querySelectorAll('a[target]')).map((a) =>
        a.getAttribute('href'),
      ),
    ).toEqual(['https://docs.example.com'])
    expect(section.querySelector('a[href^="javascript:"]')).toBeNull()
    expect(copy.paths['/api/v1/chats'].get!.description).toBe(description)
  },
)

it('resolves only local sections, revisits a restored anchor and releases observers', async () => {
  const duplicate = document.createElement('section')
  duplicate.id = 'api-list_chats'
  duplicate.dataset.apiSection = ''
  document.body.prepend(duplicate)
  const targets: Element[] = []
  const disconnect = vi.fn()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(el: Element) {
        targets.push(el)
      }
      disconnect = disconnect
    },
  )
  const original = HTMLElement.prototype.scrollIntoView
  const scrolled: HTMLElement[] = []
  HTMLElement.prototype.scrollIntoView = function () {
    if (this.id) scrolled.push(this)
  }
  try {
    const router = await render('#api-list_chats')
    const target = container.querySelector('#api-list_chats')
    expect(scrolled).toEqual([target])
    expect(targets).not.toContain(duplicate)
    const search =
      container.querySelector<HTMLInputElement>('input[type=search]')!
    const filter = async (value: string) =>
      act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(search, value)
        search.dispatchEvent(new Event('input', { bubbles: true }))
      })
    await filter('chat')
    expect(scrolled).toEqual([target])
    await filter('datasets')
    expect(container.querySelector('#api-list_chats')).toBeNull()
    await filter('')
    expect(scrolled).toEqual([
      target,
      container.querySelector('#api-list_chats'),
    ])
    await act(async () => router.navigate('#api-list_chats'))
    expect(scrolled).toHaveLength(3)
    const count = disconnect.mock.calls.length
    await act(async () => root.render(null))
    expect(disconnect.mock.calls.length).toBeGreaterThan(count)
  } finally {
    HTMLElement.prototype.scrollIntoView = original
    vi.unstubAllGlobals()
    duplicate.remove()
  }
})

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { compilationAPI, type SkillNode } from '@/api/knowledge-compilation'
import { knowledgeIndexAPI, type IndexTrace } from '@/api/knowledge-index'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { setProductLanguage } from '@/locales/i18n'
import { KnowledgeCompilationPage } from '..'

vi.mock('@/hooks/use-knowledge-request', () => ({
  useFetchKnowledgeDetail: () => ({ knowledgeBase: { name: 'Handbook' } }),
}))
vi.mock('@/hooks/use-document-request', async (original) => ({
  ...(await original<typeof import('@/hooks/use-document-request')>()),
  useFetchDocumentList: () => ({ documents: [], total: 0, isLoading: false }),
}))
vi.mock('../method-author', () => ({
  LinkedMethod: () => null,
  CreateMethod: ({ node }: { node: string }) => <div>method {node}</div>,
}))
vi.mock('../setup', () => ({ Setup: () => null }))
vi.mock('../markdown', () => ({
  Markdown: ({ text }: { text: string }) => <p>{text}</p>,
}))

const entry = (key: string, ...children: SkillNode[]): SkillNode => ({
  kwd: key,
  children: children,
  title: key,
  page_type: 'skill',
  inlinks: 0,
  outlinks: children.length,
})
const tree = (allowed = true) => ({
  kb_id: 'kb',
  can_delete: allowed,
  total: 4,
  tree: [entry('Parent', entry('Branch', entry('Leaf'))), entry('Other')],
})
const page = (name: string) => ({
  id: 'node-' + name,
  kb_id: 'kb',
  kwd: name,
  title: name,
  inlinks: [],
  outlinks: [],
  source_doc_ids: [],
  content_md: 'content ' + name,
})

let client: QueryClient
let host: HTMLDivElement
let root: Root
let router: ReturnType<typeof createMemoryRouter>
let trace: Partial<IndexTrace>

const named = (name: string, parent: ParentNode = document) =>
  [
    ...parent.querySelectorAll<HTMLButtonElement>('button, a, [role=menuitem]'),
  ].find(
    (element) =>
      (element.getAttribute('aria-label') ?? element.textContent)?.trim() ===
      name,
  )
const click = async (name: string, parent?: ParentNode) => {
  const element = named(name, parent)
  expect(element, name).toBeTruthy()
  await act(async () => {
    element!.focus()
    element!.click()
  })
}
const settle = () =>
  act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)))
const until = (check: () => void) =>
  vi.waitFor(async () => {
    await settle()
    check()
  })
const listed = () =>
  [...host.querySelectorAll('nav li a')].map((link) => link.textContent)
const list = () => host.querySelector('nav li')!.closest('nav')!
const title = () => host.querySelector('article h2')?.textContent
const dialog = () => document.querySelector('[role=alertdialog]')
const filter = async (text: string) => {
  const input = host.querySelector<HTMLInputElement>(
    'input[aria-label="Find a skill"]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const isDisabled = (name: string) => {
  const element = named(name)
  return element
    ? element.disabled || element.getAttribute('aria-disabled') === 'true'
    : undefined
}

beforeEach(async () => {
  await setProductLanguage('en-US')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  trace = {}
  vi.spyOn(compilationAPI, 'groups').mockResolvedValue({ groups: [], total: 0 })
  vi.spyOn(compilationAPI, 'allArticles').mockResolvedValue([])
  vi.spyOn(compilationAPI, 'skills').mockResolvedValue(tree())
  vi.spyOn(compilationAPI, 'skill').mockImplementation(async (_, name) =>
    page(name),
  )
  vi.spyOn(compilationAPI, 'deleteSkills').mockResolvedValue({ deleted: 1 })
  vi.spyOn(knowledgeIndexAPI, 'trace').mockImplementation(
    async () => trace as IndexTrace,
  )
  vi.spyOn(knowledgeIndexAPI, 'delete').mockResolvedValue({})
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function open(skill = '') {
  router = createMemoryRouter(
    [
      {
        path: '/knowledge/:id/compilation',
        element: <KnowledgeCompilationPage />,
      },
    ],
    {
      initialEntries: [
        `/knowledge/kb/compilation?view=skills${skill && `&skill=${skill}`}`,
      ],
    },
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  )
}

it('folds a branch away, and finds a skill by its name with the way there', async () => {
  await open()
  await until(() => expect(title()).toBe('Parent'))
  expect(listed()).toEqual(['Parent', 'Branch', 'Leaf', 'Other'])
  await click('Show or hide the skills under Parent')
  expect(listed()).toEqual(['Parent', 'Other'])
  // What is looked for shows, whatever was folded away.
  await filter('lEAf')
  expect(listed()).toEqual(['Parent', 'Branch', 'Leaf'])
  await filter('Parent')
  expect(listed()).toEqual(['Parent', 'Branch', 'Leaf'])
  await filter('nothing')
  expect(listed()).toEqual([])
  expect(host.textContent).toContain('No skill has a matching name.')
  expect(title()).toBe('Parent')
  await filter('')
  expect(listed()).toEqual(['Parent', 'Other'])
})

it('gives up reading a page that is left, and never shows it under another name', async () => {
  let arrive!: (body: ReturnType<typeof page>) => void
  vi.mocked(compilationAPI.skill).mockImplementationOnce(
    () => new Promise((done) => (arrive = done)),
  )
  await open('Leaf')
  await until(() => expect(compilationAPI.skill).toHaveBeenCalledOnce())
  await until(() => expect(listed()).toContain('Other'))
  const signal = vi.mocked(compilationAPI.skill).mock.calls[0][2]
  await click('Other', list())
  expect(signal?.aborted).toBe(true)
  await act(async () => arrive(page('Leaf')))
  await until(() => expect(host.textContent).toContain('content Other'))
  expect(host.textContent).toContain('method node-Other')
  expect(host.textContent).not.toContain('content Leaf')
})

it('deletes a skill after a question, keeps it when that fails, and goes on to one that is left', async () => {
  await open('Branch')
  await until(() => expect(isDisabled('Delete this skill')).toBe(false))
  await click('Delete this skill')
  expect(dialog()?.textContent).toContain('all skills under it')
  expect(dialog()?.textContent).toContain('Branch')
  await click('Cancel', dialog()!)
  expect(compilationAPI.deleteSkills).not.toHaveBeenCalled()

  vi.mocked(compilationAPI.deleteSkills).mockRejectedValueOnce(
    new Error('server'),
  )
  await until(() => expect(dialog()).toBeNull())
  await click('Delete this skill')
  await click('Delete', dialog()!)
  await until(() =>
    expect(dialog()?.querySelector('[role=alert]')).not.toBeNull(),
  )
  expect(title()).toBe('Branch')

  await until(() => expect(named('Delete', dialog()!)?.disabled).toBe(false))
  vi.mocked(compilationAPI.skills).mockResolvedValue({
    ...tree(),
    total: 2,
    tree: [entry('Parent'), entry('Other')],
  })
  await click('Delete', dialog()!)
  await until(() => expect(dialog()).toBeNull())
  expect(compilationAPI.deleteSkills).toHaveBeenLastCalledWith('kb', 'Branch')
  expect(listed()).toEqual(['Parent', 'Other'])
  await until(() => expect(title()).toBe('Parent'))
  expect(router.state.location.search).toBe('?view=skills')
})

it('deletes all skills through their own request, not with the index', async () => {
  await open()
  await until(() => expect(title()).toBe('Parent'))
  await click('More actions')
  await until(() => expect(isDisabled('Delete all skills')).toBe(false))
  await click('Delete all skills')
  await until(() =>
    expect(dialog()?.textContent).toContain('private skills are kept'),
  )
  vi.mocked(compilationAPI.skills).mockResolvedValue({
    kb_id: 'kb',
    can_delete: false,
    total: 0,
    tree: [],
  })
  await click('Confirm', dialog()!)
  await until(() =>
    expect(host.textContent).toContain('Turn your documents into skills'),
  )
  expect(compilationAPI.deleteSkills).toHaveBeenCalledExactlyOnceWith('kb')
  expect(knowledgeIndexAPI.delete).not.toHaveBeenCalled()
})

it('offers no deletion without the right to it, and tries a failed read again', async () => {
  vi.mocked(compilationAPI.skills)
    .mockRejectedValueOnce(new Error('tree'))
    .mockResolvedValue(tree(false))
  vi.mocked(compilationAPI.skill).mockRejectedValueOnce(new Error('page'))
  await open()
  await until(() => expect(named('Retry')).toBeTruthy())
  await click('Retry')
  await until(() => expect(listed()).toHaveLength(4))
  await until(() => expect(named('Retry')).toBeTruthy())
  await click('Retry')
  await until(() => expect(host.textContent).toContain('content Parent'))
  expect(named('Delete this skill')).toBeUndefined()
  await click('More actions')
  await until(() => expect(named('Refresh')).toBeTruthy())
  expect(named('Delete all skills')).toBeUndefined()
})

it('deletes nothing while the skills are being written, and reads them again afterwards', async () => {
  trace = { id: 'job', progress: 0.5 }
  await open()
  await until(() => expect(isDisabled('Delete this skill')).toBe(true))
  await click('More actions')
  await until(() => expect(isDisabled('Delete all skills')).toBe(true))
  const before = vi.mocked(compilationAPI.skills).mock.calls.length
  trace = { id: 'job', progress: 1 }
  await act(async () => {
    client.setQueryData(compilationKeys.trace('kb', 'skill'), trace)
  })
  await until(() => expect(isDisabled('Delete this skill')).toBe(false))
  expect(vi.mocked(compilationAPI.skills).mock.calls.length).toBeGreaterThan(
    before,
  )
})

it('reads the skills again after a build that was over when it was first seen', async () => {
  trace = { id: 'first', progress: 1 }
  await open()
  await until(() => expect(listed()).toHaveLength(4))
  await settle()
  const before = vi.mocked(compilationAPI.skills).mock.calls.length
  vi.mocked(compilationAPI.skills).mockResolvedValue({
    ...tree(),
    total: 1,
    tree: [entry('New')],
  })
  await act(async () => {
    client.setQueryData(compilationKeys.trace('kb', 'skill'), {
      id: 'second',
      progress: 1,
    })
  })
  await until(() => expect(listed()).toEqual(['New']))
  expect(vi.mocked(compilationAPI.skills).mock.calls).toHaveLength(before + 1)
})

it('leaves the header the service writes out of the text, and other text alone', async () => {
  vi.mocked(compilationAPI.skill)
    .mockResolvedValueOnce({
      ...page('Parent'),
      content_md:
        '---\nname: Parent\ndescription: >\n  Intro\nlevel: 2\nnum_documents: 1\n---\n\n## Overview\n\nIntro',
    })
    .mockResolvedValueOnce({
      ...page('Other'),
      content_md: '---\nname: Other\n---\n\nOther content',
    })
  await open()
  await until(() => expect(host.textContent).toContain('## Overview'))
  expect(host.textContent).not.toContain('num_documents')
  await click('Other', list())
  await until(() => expect(host.textContent).toContain('name: Other'))
})

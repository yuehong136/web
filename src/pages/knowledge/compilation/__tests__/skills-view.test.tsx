import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { compilationAPI, type SkillNode } from '@/api/knowledge-compilation'
import { knowledgeIndexAPI } from '@/api/knowledge-index'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { setProductLanguage } from '@/locales/i18n'
import { Results } from '../results'

vi.mock('../method-author', () => ({
  CreateMethod: ({ node }: { node: string }) => <div>method {node}</div>,
}))
vi.mock('../markdown', () => ({
  Markdown: ({ text }: { text: string }) => <p>{text}</p>,
}))

const entry = (key: string, ...children: SkillNode[]): SkillNode => ({
  skill_kwd: key,
  children_kwd: children,
  md_with_weight: 'summary',
})
const tree = (allowed = true) => ({
  kb_id: 'kb',
  can_delete: allowed,
  skill_with_weight: [
    entry('Parent', entry('Branch', entry('Leaf'))),
    entry('Other'),
  ],
})
const page = (name: string) => ({
  id: 'node-' + name,
  kb_id: 'kb',
  skill_kwd: name,
  md_with_weight: 'content ' + name,
})
const detail = (label: string) =>
  [...document.querySelectorAll('button')].find(
    (button) =>
      button.getAttribute('aria-label') === label ||
      button.textContent === label,
  )
const click = async (name: string) => {
  const element = detail(name)
  expect(element, name).toBeTruthy()
  await act(async () => element!.click())
}
const settle = async () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const until = (check: () => void) =>
  vi.waitFor(async () => {
    await settle()
    check()
  })
const filter = async (text: string) => {
  const input = document.querySelector<HTMLInputElement>(
    'nav input[type=search]',
  )!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

let client: QueryClient
let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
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
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  vi.spyOn(compilationAPI, 'articles').mockResolvedValue({
    items: [],
    total: 0,
  })
  vi.spyOn(compilationAPI, 'artifactTopics').mockResolvedValue({
    items: [],
    total: 0,
  })
  vi.spyOn(compilationAPI, 'skills').mockResolvedValue(tree())
  vi.spyOn(compilationAPI, 'skill').mockImplementation(async (_, name) =>
    page(name),
  )
  vi.spyOn(compilationAPI, 'deleteSkills').mockResolvedValue({ deleted: 1 })
  vi.spyOn(knowledgeIndexAPI, 'trace').mockResolvedValue({})
  vi.spyOn(knowledgeIndexAPI, 'delete').mockResolvedValue({})
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function mount() {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Results id="kb" />
      </QueryClientProvider>,
    ),
  )
  await click('Skills')
  await settle()
}

it('filters by path and title, aborts obsolete reads and never displays an old page in another tab', async () => {
  let resolve!: (body: ReturnType<typeof page>) => void
  vi.mocked(compilationAPI.skill).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  await mount()
  await until(() => expect(detail('Leaf')).toBeTruthy())
  expect(host.textContent).toContain('Skill pages (4)')
  expect(compilationAPI.skill).not.toHaveBeenCalled()
  await click('Show or hide pages under Parent')
  expect(detail('Leaf')).toBeUndefined()
  await filter('lEAf')
  expect(detail('Parent')).toBeTruthy()
  expect(detail('Branch')).toBeTruthy()
  expect(detail('Leaf')).toBeTruthy()
  expect(detail('Other')).toBeUndefined()
  await filter('nothing')
  expect(host.textContent).toContain('No matching')
  await filter('Parent')
  expect(detail('Leaf')).toBeTruthy()
  await click('Leaf')
  const firstSignal = vi.mocked(compilationAPI.skill).mock.calls[0][2]
  await click('Parent')
  expect(firstSignal?.aborted).toBe(true)
  await act(async () => resolve(page('Leaf')))
  await until(() => expect(host.textContent).toContain('content Parent'))
  expect(host.textContent).toContain('method node-Parent')
  expect(host.textContent).not.toContain('content Leaf')
  expect(detail('Parent')?.getAttribute('aria-current')).toBe('page')
  await click('Wiki')
  expect(host.textContent).not.toContain('content Parent')
  await click('Skills')
  await until(() => expect(detail('Leaf')).toBeTruthy())
  expect(host.querySelector('article')).toBeNull()
})

it('deletes a branch without selecting it, retains failures, and invalidates page and tree caches', async () => {
  await mount()
  await until(() =>
    expect(detail('Delete all skill pages')?.disabled).toBe(false),
  )
  await click('Leaf')
  await until(() => expect(host.textContent).toContain('content Leaf'))
  await click('Delete Parent')
  expect(document.body.textContent).toContain('nested')
  await click('Cancel')
  expect(compilationAPI.deleteSkills).not.toHaveBeenCalled()
  expect(detail('Leaf')?.getAttribute('aria-current')).toBe('page')
  vi.mocked(compilationAPI.deleteSkills).mockRejectedValueOnce(
    new Error('server'),
  )
  await click('Delete Parent')
  await click('Delete')
  await until(() =>
    expect(
      document.querySelector('[role=alertdialog] [role=alert]'),
    ).not.toBeNull(),
  )
  expect(host.textContent).toContain('content Leaf')
  vi.mocked(compilationAPI.skills).mockResolvedValue({
    ...tree(),
    skill_with_weight: [entry('Other')],
  })
  vi.mocked(compilationAPI.skill).mockResolvedValue(null)
  await click('Delete')
  await until(() => expect(detail('Leaf')).toBeUndefined())
  expect(compilationAPI.deleteSkills).toHaveBeenLastCalledWith('kb', 'Parent')
  expect(host.querySelector('article')).toBeNull()
  expect(detail('Other')).toBeTruthy()
  await until(() =>
    expect(document.querySelector('[role=alertdialog]')).toBeNull(),
  )
  vi.mocked(compilationAPI.skills).mockResolvedValue(null)
  await click('Delete all skill pages')
  await click('Delete')
  await until(() => expect(host.textContent).toContain('No results yet.'))
  expect(compilationAPI.deleteSkills).toHaveBeenLastCalledWith('kb', undefined)
  expect(detail('Delete all skill pages')).toBeUndefined()
  expect(knowledgeIndexAPI.delete).not.toHaveBeenCalled()
})

it('recovers failed reads and removes the selection on an empty or unauthorized refresh', async () => {
  vi.mocked(compilationAPI.skills)
    .mockRejectedValueOnce(new Error('tree'))
    .mockResolvedValue(tree(false))
  vi.mocked(compilationAPI.skill).mockRejectedValueOnce(new Error('page'))
  await mount()
  await until(() => expect(host.querySelector('[role=alert]')).toBeTruthy())
  await click('Retry')
  await until(() => expect(detail('Leaf')).toBeTruthy())
  expect(detail('Delete Leaf')).toBeUndefined()
  expect(detail('Delete all skill pages')).toBeUndefined()
  await click('Leaf')
  await until(() => expect(host.querySelector('[role=alert]')).toBeTruthy())
  await click('Retry')
  await until(() => expect(host.textContent).toContain('content Leaf'))
  vi.mocked(compilationAPI.skills).mockResolvedValueOnce(null)
  await click('Refresh')
  await until(() => expect(host.textContent).toContain('No results yet.'))
  await click('Refresh')
  await until(() => expect(detail('Leaf')).toBeTruthy())
  expect(host.textContent).not.toContain('content Leaf')
})

it('blocks both destructive actions while generating and refreshes on completion', async () => {
  const key = compilationKeys.trace('kb', 'skill')
  const trace = { id: 'job', progress: 0.5 }
  client.setQueryData(key, trace)
  vi.mocked(knowledgeIndexAPI.trace).mockImplementation(async (_, type) =>
    type === 'skill'
      ? (trace as Awaited<ReturnType<typeof knowledgeIndexAPI.trace>>)
      : {},
  )
  await mount()
  await until(() => expect(detail('Delete Leaf')?.disabled).toBe(true))
  expect(detail('Delete all skill pages')?.disabled).toBe(true)
  expect(detail('Delete results')).toBeUndefined()
  const previous = vi.mocked(compilationAPI.skills).mock.calls.length
  await act(async () => {
    client.setQueryData(key, { ...trace, progress: 1 })
  })
  await until(() => expect(detail('Delete Leaf')?.disabled).toBe(false))
  expect(vi.mocked(compilationAPI.skills).mock.calls.length).toBeGreaterThan(
    previous,
  )
  expect(detail('Delete results')).toBeUndefined()
})

it('avoids rendering the generated YAML as a heading while preserving ordinary Markdown', async () => {
  vi.mocked(compilationAPI.skill)
    .mockResolvedValueOnce({
      ...page('Leaf'),
      md_with_weight:
        '---\nname: Leaf\ndescription: >\n  Intro\nlevel: 2\nnum_documents: 1\n---\n\n## Overview\n\nIntro',
    })
    .mockResolvedValueOnce({
      ...page('Parent'),
      md_with_weight: '---\nname: Parent\n---\n\nOther content',
    })
  await mount()
  await until(() => expect(detail('Leaf')).toBeTruthy())
  await click('Leaf')
  await until(() => expect(host.textContent).toContain('## Overview'))
  expect(host.textContent).not.toContain('num_documents')
  await click('Parent')
  await until(() => expect(host.textContent).toContain('name: Parent'))
})

it('refreshes only this Wiki on completion even if the old articles are still fresh', async () => {
  client.setDefaultOptions({ queries: { retry: false, staleTime: 300_000 } })
  const key = compilationKeys.trace('kb', 'artifact')
  const active = { id: 'rebuild', progress: 0.3 }
  client.setQueryData(key, active)
  const stale = [
    compilationKeys.result('kb', 'article', 'topic', 'atlas'),
    compilationKeys.result('kb', 'versions', 'atlas', 1),
    compilationKeys.result('kb', 'graph'),
    compilationKeys.result('kb', 'search', 'Roads'),
  ]
  const other = [
    compilationKeys.result('other', 'articles', 1, ''),
    compilationKeys.result('kb', 'skills'),
  ]
  for (const cached of [...stale, ...other])
    client.setQueryData(cached, 'older')
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Results id="kb" />
      </QueryClientProvider>,
    ),
  )
  await until(() => expect(host.textContent).toContain('No results yet.'))
  expect(knowledgeIndexAPI.trace).not.toHaveBeenCalled()
  vi.mocked(compilationAPI.articles).mockResolvedValue({
    items: [{ slug: 'atlas', page_type: 'topic', title: 'Roadside Atlas' }],
    total: 1,
  })
  await act(async () => {
    client.setQueryData(key, { ...active, progress: 1 })
  })
  await until(() => expect(detail('Roadside Atlas')).toBeTruthy())
  expect(compilationAPI.articles).toHaveBeenCalledTimes(2)
  expect(compilationAPI.artifactTopics).toHaveBeenCalledTimes(2)
  for (const cached of stale)
    expect(client.getQueryState(cached)?.isInvalidated).toBe(true)
  for (const cached of other)
    expect(client.getQueryState(cached)?.isInvalidated).toBe(false)
  await act(async () => {
    client.setQueryData(key, { ...active, progress: 1, refresh: true })
  })
  await settle()
  expect(compilationAPI.articles).toHaveBeenCalledTimes(2)
})

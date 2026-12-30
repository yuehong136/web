import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { knowledgeAPI } from '@/api/knowledge'
import type { KnowledgeBase } from '@/types/api'
import { knowledgeFiles, type LibraryFile } from '@/api/knowledge-files'
import { setProductLanguage } from '@/locales/i18n'
import { LibraryDialog } from '../components/library-dialog'

let native: ReturnType<typeof stubNativeDialog>
let root: Root
let container: HTMLDivElement
let client: QueryClient

const file = (id: string, type = 'pdf'): LibraryFile => ({
  id,
  type,
  parent_id: 'root',
  name: id,
  kbs_info: [],
})
const contents = (...entries: LibraryFile[]) => ({
  folder: 'root',
  entries,
  total: entries.length,
})
const named = (name: string) =>
  document.querySelector<HTMLButtonElement>('[aria-label="' + name + '"]')!
const action = (name: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (element) => element.textContent === name,
  )!
const settle = async (pending = false) => {
  // Flush each notification after React has mounted the query observer.
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((done) => setTimeout(done, 0))
      })
      expect(client.isFetching()).toBe(0)
      if (!pending) expect(client.isMutating()).toBe(0)
    },
    { interval: 10, timeout: 2000 },
  )
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0))
  })
}
const click = async (element: HTMLElement, pending = false) => {
  await act(async () => element.click())
  await settle(pending)
}
const render = async (datasetId = 'kb', pending = false) => {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <LibraryDialog
          trigger={createRef()}
          close={vi.fn()}
          dataset={{ id: datasetId, name: 'Demo' }}
        />
      </QueryClientProvider>,
    ),
  )
  await settle(pending)
}
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  native = stubNativeDialog()
  client = new QueryClient()
})
afterEach(async () => {
  await act(async () => root.unmount())
  native.restore()
  client.clear()
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const target = (id: string, name = id) =>
  ({ id, name, nickname: 'Owner' }) as KnowledgeBase
const mapping = (kb_id: string) => ({ kb_id, document_id: 'doc-' + kb_id })
const openButton = 'Manage links for Report.pdf'
const search = 'Search knowledge bases'
const fixture = (linked = ['Existing']) => {
  const initial = { ...file('Report.pdf'), kbs_info: linked.map(mapping) }
  const list = vi
    .spyOn(knowledgeFiles, 'list')
    .mockResolvedValue(contents(initial))
  const candidates = vi
    .spyOn(knowledgeAPI.knowledgeBase, 'list')
    .mockImplementation(async (params) => {
      if (params?.ids)
        return {
          kbs: params.ids.map((id) => target(id)).reverse(),
          total: params.ids.length,
        }
      return {
        kbs: [target(params?.page === 2 ? 'Offscreen' : 'Candidate')],
        total: 21,
      }
    })
  const link = vi.spyOn(knowledgeFiles, 'link').mockResolvedValue()
  return { initial, link, list, candidates }
}
const edit = async () => {
  await render()
  await click(named(openButton))
}
const changes = async () => {
  await edit()
  await click(named('Link to Existing'))
  await click(named('Candidate'))
  await click(action('Review changes (2)'))
}
const enter = async (value: string) => {
  await act(async () => {
    const input = named(search)
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 235))
  })
}
it('hydrates all linked identities across batches and confirms only the edited delta', async () => {
  const { initial, link, list, candidates } = fixture(
    Array.from({ length: 101 }, (_, i) => 'Knowledge ' + i),
  )
  await edit()
  expect(document.activeElement).toBe(named(search))
  const lookups = candidates.mock.calls.filter(([params]) => params?.ids)
  expect(lookups.map(([params]) => params!.ids!.length)).toEqual([100, 1])
  expect(named('Link to Knowledge 100').getAttribute('aria-checked')).toBe(
    'true',
  )
  expect(action('Review changes (0)').disabled).toBe(true)
  await click(named('Link to Knowledge 100'))
  await click(action('Next page'))
  await click(named('Offscreen'))
  await click(action('Review changes (2)'))
  expect(document.activeElement?.textContent).toContain('Review link changes')
  expect(document.body.textContent).toContain('parsing results')
  expect(document.body.textContent).not.toContain('Knowledge 99')
  expect(link).not.toHaveBeenCalled()
  await click(action('Back'))
  expect(named('Link to Knowledge 100').getAttribute('aria-checked')).toBe(
    'false',
  )
  await click(action('Review changes (2)'))
  const concurrent = mapping('Untouched')
  list.mockResolvedValueOnce(
    contents({ ...initial, kbs_info: [...initial.kbs_info, concurrent] }),
  )
  link.mockImplementationOnce(async () => {
    list.mockResolvedValue(
      contents({
        ...initial,
        kbs_info: [
          ...initial.kbs_info.slice(0, 100),
          concurrent,
          mapping('Offscreen'),
        ],
      }),
    )
  })
  await click(action('Apply changes'))
  expect(link).toHaveBeenCalledExactlyOnceWith({
    mode: 'replace',
    fileId: initial.id,
    datasetIds: ['Offscreen'],
    remove: ['Knowledge 100'],
  })
  expect(document.body.textContent).toContain('Knowledge base links updated.')
  expect(document.activeElement).toBe(named(openButton))
})
it.each(['stale document', 'renamed dataset', 'file moved'])(
  'requires a fresh confirmation after %s',
  async (reason) => {
    const { initial, list, link, candidates } = fixture()
    await changes()
    if (reason === 'stale document')
      list.mockResolvedValue(
        contents({
          ...initial,
          kbs_info: [{ kb_id: 'Existing', document_id: 'new' }],
        }),
      )
    if (reason === 'file moved') list.mockResolvedValue(contents())
    if (reason === 'renamed dataset')
      candidates.mockResolvedValueOnce({
        kbs: [target('Existing', 'Replaced'), target('Candidate')],
        total: 2,
      })
    await click(action('Apply changes'))
    expect(link).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('could not be confirmed')
    await click(action('Check current links'))
    if (reason === 'file moved')
      expect(document.body.textContent).toContain('unavailable')
    if (reason === 'stale document')
      expect(named('Link to Existing').getAttribute('aria-checked')).toBe(
        'true',
      )
    expect(link).not.toHaveBeenCalled()
  },
)
it.each(['missing', 'duplicate'])(
  'disables editing on %s dataset permission results',
  async (kind) => {
    const { link, candidates } = fixture(['A', 'B'])
    candidates.mockResolvedValueOnce({
      kbs: kind === 'missing' ? [] : [target('A'), target('A')],
      total: 2,
    })
    await edit()
    expect(document.querySelector('[role="alert"]')).toBeTruthy()
    expect(action('Review changes (0)').disabled).toBe(true)
    expect(named('Candidate').hasAttribute('disabled')).toBe(true)
    expect(link).not.toHaveBeenCalled()
  },
)
it('reloads partially applied changes without replaying acknowledged additions', async () => {
  const { link, list, initial } = fixture()
  await changes()
  link.mockImplementationOnce(async () => {
    list.mockResolvedValue(
      contents({
        ...initial,
        kbs_info: [mapping('Existing'), mapping('Candidate')],
      }),
    )
    throw new Error('response lost')
  })
  await click(action('Apply changes'))
  await click(action('Check current links'))
  expect(link).toHaveBeenCalledTimes(1)
  await click(action('Review changes (1)'))
  expect(document.body.textContent).not.toContain('Candidate')
  link.mockImplementationOnce(async () => {
    list.mockResolvedValue(
      contents({ ...initial, kbs_info: [mapping('Candidate')] }),
    )
  })
  await click(action('Apply changes'))
  expect(link).toHaveBeenLastCalledWith({
    mode: 'replace',
    fileId: initial.id,
    datasetIds: [],
    remove: ['Existing'],
  })
})
it('keeps a late search response out of the current results and drops drafts across owners', async () => {
  const { candidates, link } = fixture([])
  await edit()
  let resolve!: (data: { kbs: KnowledgeBase[]; total: number }) => void
  candidates.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  await enter('slow')
  candidates.mockResolvedValueOnce({
    kbs: [target('other', 'Chosen')],
    total: 1,
  })
  await enter('fast')
  await settle()
  await act(async () => resolve({ kbs: [target('old', 'Late')], total: 1 }))
  expect(named('Late')).toBeNull()
  await click(named('Chosen'))
  await click(action('Review changes (1)'))
  await render('another')
  expect(action('Apply changes')).toBeUndefined()
  expect(link).not.toHaveBeenCalled()
})

it('cancels the preflight when the dialog is rebound while saving', async () => {
  const { link, candidates } = fixture()
  await changes()
  let resolve!: (res: { kbs: KnowledgeBase[]; total: number }) => void
  candidates.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      }),
  )
  await click(action('Apply changes'), true)
  await render('switched', true)
  await act(async () => {
    resolve({ kbs: [target('Existing'), target('Candidate')], total: 2 })
    await new Promise((done) => setTimeout(done, 10))
  })
  expect(link).not.toHaveBeenCalled()
})
it('does not collapse namesakes or submit twice, and rejects a missing readback', async () => {
  const { link, candidates } = fixture([])
  candidates.mockImplementation(async (params) => ({
    kbs: (params?.ids ?? ['one', 'two']).map((id) => ({
      ...target(id, 'Library'),
      nickname: id === 'one' ? 'Anna' : 'Dae',
    })),
    total: params?.ids?.length ?? 2,
  }))
  await edit()
  const choices = document.querySelectorAll<HTMLButtonElement>(
    '[aria-label="Library"]',
  )
  expect(choices).toHaveLength(2)
  await click(choices[1])
  await click(action('Review changes (1)'))
  expect(document.body.textContent).toContain('Dae')
  expect(document.body.textContent).not.toContain('Anna')
  const apply = action('Apply changes')
  await act(async () => {
    apply.click()
    apply.click()
  })
  await settle()
  expect(link).toHaveBeenCalledExactlyOnceWith({
    mode: 'replace',
    fileId: 'Report.pdf',
    datasetIds: ['two'],
    remove: [],
  })
  expect(document.body.textContent).toContain('could not be confirmed')
})

import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { APIError } from '@/api/client'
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
const settle = async () => {
  // Flush each notification after React has mounted the query observer.
  await vi.waitFor(
    async () => {
      await act(async () => {
        await new Promise((done) => setTimeout(done, 0))
      })
      expect(client.isFetching()).toBe(0)
      expect(client.isMutating()).toBe(0)
    },
    { interval: 10, timeout: 2000 },
  )
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0))
  })
}
const click = async (element: HTMLElement) => {
  await act(async () => element.click())
  await settle()
}
const render = async (datasetId = 'kb') => {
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
  await settle()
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

it('keeps failed selections, distinguishes the receipt from readback and disables duplicate links', async () => {
  const row = file('Report.pdf')
  const linked = {
    ...file('First.pdf'),
    kbs_info: [{ kb_id: 'kb', document_id: 'doc-kb' }],
  }
  const list = vi
    .spyOn(knowledgeFiles, 'list')
    .mockResolvedValue(contents(row, linked))
  const link = vi
    .spyOn(knowledgeFiles, 'link')
    .mockRejectedValueOnce(new APIError(403, '403', 'internal'))
    .mockResolvedValue()
  await render()
  expect(named('First.pdf').hasAttribute('disabled')).toBe(true)
  await click(named('Report.pdf'))
  await click(action('Add (1)'))
  expect(named('Report.pdf').getAttribute('aria-checked')).toBe('true')
  expect(document.querySelector('[role=alert]')?.textContent).toContain(
    'do not have access',
  )
  await click(action('Add (1)'))
  expect(link).toHaveBeenLastCalledWith({
    mode: 'add',
    fileIds: ['Report.pdf'],
    datasetIds: ['kb'],
  })
  expect(document.body.textContent).toContain('Submitted')
  expect(named('Report.pdf').hasAttribute('disabled')).toBe(true)
  list.mockResolvedValue(
    contents({ ...row, kbs_info: [{ kb_id: 'kb', document_id: 'doc-kb' }] }),
  )
  await click(action('Refresh'))
  expect(document.body.textContent).toContain('Already added')
  expect(document.body.textContent).not.toContain('Submitted')
  expect(link).toHaveBeenCalledTimes(2)
})

it('only moves unlinked files to a different ordinary folder', async () => {
  const row = file('Report.pdf')
  const source = contents(
    row,
    file('.knowledgebase', 'folder'),
    file('Archive', 'folder'),
    {
      ...file('Linked.pdf'),
      kbs_info: [{ kb_id: 'other', document_id: 'doc-other' }],
    },
  )
  vi.spyOn(knowledgeFiles, 'list').mockImplementation(async (parent) =>
    parent === 'Archive' ? { ...contents(), folder: 'Archive' } : source,
  )
  const move = vi.spyOn(knowledgeFiles, 'move').mockResolvedValue()
  await render()
  expect(named('Move Linked.pdf')).toBeNull()
  await click(named('Move Report.pdf'))
  expect(action('Knowledge base files')).toBeUndefined()
  const destination = () => document.querySelector('[aria-current="location"]')
  expect(destination()).toBeNull()
  expect(action('Move here').disabled).toBe(true)
  await click(action('Archive'))
  await settle()
  expect(destination()?.textContent).toBe('Archive')
  expect(destination()?.className).toContain(
    'aria-[current=location]:bg-sunken',
  )
  await click(named('Parent folder'))
  expect(action('Move here').disabled).toBe(true)
  expect(destination()).toBeNull()
  await click(action('Archive'))
  await settle()
  expect(destination()?.textContent).toBe('Archive')
  await click(action('Move here'))
  expect(move).toHaveBeenCalledExactlyOnceWith('Report.pdf', 'Archive')
  expect(destination()).toBeNull()
})

it('links to the open dataset beyond the first hundred without replacing another link', async () => {
  const row = {
    ...file('shared.pdf'),
    kbs_info: [{ kb_id: 'other', document_id: 'doc-other' }],
  }
  const list = vi.spyOn(knowledgeFiles, 'list').mockResolvedValue(contents(row))
  const link = vi.spyOn(knowledgeFiles, 'link').mockResolvedValue()
  await render('kb101')
  await click(named('shared.pdf'))
  await click(action('Add (1)'))
  expect(link).toHaveBeenCalledExactlyOnceWith({
    mode: 'add',
    fileIds: ['shared.pdf'],
    datasetIds: ['kb101'],
  })
  list.mockResolvedValue(
    contents({
      ...row,
      kbs_info: [...row.kbs_info, { kb_id: 'kb101', document_id: 'doc-kb101' }],
    }),
  )
  await click(action('Refresh'))
  expect(named('shared.pdf').hasAttribute('disabled')).toBe(true)
  expect(document.body.textContent).toContain('Already added')
})

it('appends folders and files together without replacing any existing links', async () => {
  vi.spyOn(knowledgeFiles, 'list').mockResolvedValue(
    contents(file('Archive', 'folder'), file('Report.pdf')),
  )
  const link = vi.spyOn(knowledgeFiles, 'link').mockResolvedValue()
  await render()
  await click(named('Add all files in Archive'))
  await click(named('Report.pdf'))
  expect(document.body.textContent).toContain('subfolders')
  await click(action('Add (2)'))
  expect(link).toHaveBeenCalledExactlyOnceWith({
    mode: 'add',
    fileIds: ['Archive', 'Report.pdf'],
    datasetIds: ['kb'],
  })
})

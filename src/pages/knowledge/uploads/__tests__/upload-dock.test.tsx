import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { UploadDock } from '../upload-dock'
import {
  clearUploads,
  startUploads,
  uploadStore,
  watchUploads,
} from '../upload-store'

const mocks = vi.hoisted(() => ({ uploadFile: vi.fn(), parse: vi.fn() }))
vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: {
    document: { uploadFile: mocks.uploadFile, parse: mocks.parse },
  },
}))

type Answer = {
  progress: (percent: number) => void
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
}
let answers: Map<string, Answer>
let root: Root
let container: HTMLDivElement
let stopWatching: () => void
const dock = () => container.querySelector('[data-slot="upload-dock"]')!
const row = (name: string) =>
  [...dock().querySelectorAll('li[data-status]')].find((item) =>
    item.textContent?.includes(name),
  )!
const press = (label: string) =>
  act(async () =>
    [...dock().querySelectorAll('button')]
      .find((button) =>
        [button.getAttribute('aria-label'), button.textContent].includes(label),
      )!
      .click(),
  )
const pointer = (type: 'pointerover' | 'pointerout') =>
  act(
    async () =>
      void dock().dispatchEvent(new PointerEvent(type, { bubbles: true })),
  )
const start = (...names: string[]) =>
  act(async () =>
    startUploads(
      'kb',
      names.map((name) => ({ file: new File(['bytes'], name) })),
    ),
  )
const store = (name: string) =>
  act(async () =>
    answers.get(name)!.resolve([{ id: name, name, dataset_id: 'kb' }]),
  )

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  await changeLanguage('en-US')
  vi.useFakeTimers()
  answers = new Map()
  stopWatching = watchUploads('kb')
  mocks.parse.mockReset().mockResolvedValue(undefined)
  mocks.uploadFile
    .mockReset()
    .mockImplementation((_dataset, file, { onProgress }) => {
      const { promise, resolve, reject } = Promise.withResolvers()
      answers.set(file.name, { progress: onProgress, resolve, reject })
      return promise
    })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const router = createMemoryRouter([
    { path: '/', element: <UploadDock datasetId="kb" /> },
  ])
  await act(async () => root.render(<RouterProvider router={router} />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  clearUploads()
  stopWatching()
  container.remove()
  vi.useRealTimers()
})

it('names each file with its own progress and controls', async () => {
  await start('a.pdf', 'b.pdf', 'c.pdf', 'd.pdf')
  await act(async () => answers.get('a.pdf')!.progress(42))
  expect(row('a.pdf').textContent).toContain('42%')
  const progress = row('a.pdf').querySelector('progress')!
  expect(progress.value).toBe(42)
  expect(progress.getAttribute('aria-label')).toBe('a.pdf')
  // Sent, but the service has not confirmed it yet.
  await act(async () => answers.get('a.pdf')!.progress(100))
  expect(row('a.pdf').textContent).not.toContain('100%')
  expect(row('d.pdf').getAttribute('data-status')).toBe('queued')

  await press('Cancel upload: b.pdf')
  expect(row('b.pdf').getAttribute('data-status')).toBe('cancelled')
  await act(async () => answers.get('c.pdf')!.reject(new Error('private')))
  expect(row('c.pdf').getAttribute('data-status')).toBe('failed')
  expect(dock().textContent).not.toContain('private')
  await press('Upload again: c.pdf')
  expect(['queued', 'uploading']).toContain(
    row('c.pdf').getAttribute('data-status'),
  )
})

it('keeps its rows in place while it is being used, and tidies up after', async () => {
  const order = () =>
    [...dock().querySelectorAll('li[data-status]')].map((item) =>
      item.querySelector('[title]')?.getAttribute('title'),
    )
  await start('a.pdf', 'b.pdf', 'c.pdf')
  await pointer('pointerover')
  await store('a.pdf')
  await start('d.pdf')
  expect(order()).toEqual(['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf'])
  await pointer('pointerout')
  expect(order()).toEqual(['b.pdf', 'c.pdf', 'd.pdf', 'a.pdf'])
})

it('leaves by itself when all is well, but not while it is being used', async () => {
  await start('a.pdf')
  await store('a.pdf')
  await pointer('pointerover')
  await act(async () => void vi.advanceTimersByTime(60_000))
  expect(uploadStore.getState().items).toHaveLength(1)
  await pointer('pointerout')
  await act(async () => void vi.advanceTimersByTime(60_000))
  expect(uploadStore.getState().items).toEqual([])
})

it('keeps the focus when the button that had it goes away with its file', async () => {
  await start('a.pdf', 'b.pdf')
  const cancel = row('a.pdf').querySelector('button')!
  await act(async () => cancel.focus())
  await store('a.pdf')
  expect(cancel.isConnected).toBe(false)
  expect(document.activeElement).toBe(dock())
  await store('b.pdf')
  // Still in use, so it stays; once the reader moves on it leaves.
  await act(async () => void vi.advanceTimersByTime(60_000))
  expect(uploadStore.getState().items).toHaveLength(2)
  await act(async () => (document.activeElement as HTMLElement).blur())
  await act(async () => void vi.advanceTimersByTime(60_000))
  expect(uploadStore.getState().items).toEqual([])
})

it('says out loud how far it is and how it ended', async () => {
  const said = () => dock().querySelector('output')?.textContent
  await start('a.pdf', 'b.pdf')
  await store('a.pdf')
  expect(said()).toBe('1 of 2 done')
  await act(async () => answers.get('b.pdf')!.reject(new Error('private')))
  expect(said()).toBe('1 file was not uploaded')
})

it('stays with what went wrong until it is closed', async () => {
  await act(async () =>
    startUploads('kb', [{ file: new File(['x'], 'a.pdf') }], {
      rejected: [{ name: 'reports/setup.exe', reason: 'type' }],
    }),
  )
  await store('a.pdf')
  await act(async () => void vi.advanceTimersByTime(60_000))
  expect(dock().textContent).toContain('reports/setup.exe')
  await press('Close the upload list')
  expect(uploadStore.getState()).toMatchObject({ items: [], rejected: [] })
})

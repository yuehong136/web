import { act } from 'react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppToaster } from '@/components/ui/app-toaster'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { toast } from '@/lib/toast'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { useAuthStore } from '@/stores/auth'
import { KnowledgeCreatePage } from '../../KnowledgeCreatePage'

const runtime = vi.hoisted(() => ({ value: 'python' }))
const { createKnowledge, startUploads } = vi.hoisted(() => ({
  createKnowledge: vi.fn(),
  startUploads: vi.fn(),
}))
vi.mock('@/hooks/use-default-model-request', () => ({
  useDefaultModelRequest: () => ({
    tenantInfo: { tenant_id: 'a', embd_id: 'default@Provider' },
  }),
}))
vi.mock('@/hooks/use-builtin-parsers', () => ({
  useBuiltinParsers: () => ({
    runtimeReady: true,
    runtime: runtime.value,
    loading: false,
    failed: false,
    options: [{ value: 'naive', label: 'General', disabled: false }],
    available: (id: string) => id === 'naive',
  }),
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ data: {}, isLoading: false }),
}))
vi.mock('@/hooks/use-knowledge-request', () => ({
  useCreateKnowledge: () => ({ createKnowledge }),
}))
vi.mock('@/components/models/model-select', () => ({ ModelSelect: () => null }))
vi.mock('@/components/models/model-select-options', () => ({
  embeddingOptions: () => ({ options: [] }),
}))
vi.mock('../../uploads/upload-store', () => ({ startUploads }))
vi.mock('../../uploads/load', () => ({
  UploadDock: { preload: vi.fn(async () => undefined) },
}))

const view = createReactHarness()
let router: ReturnType<typeof createMemoryRouter>
const t = (key: string, values: Record<string, unknown> = {}) =>
  i18n.t(`knowledge.create.${key}`, values)
const path = () => router.state.location.pathname
const settle = () =>
  act(async () => new Promise((done) => setTimeout(done, 10)))
const go = async (to: string) => {
  await act(async () => {
    void router.navigate(to)
  })
  await settle()
}
const button = (name: string) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === name,
  )!
const click = async (name: string) => {
  await act(async () => button(name).click())
  await settle()
}
const typeName = (value: string) =>
  act(async () => {
    const input = document.querySelector<HTMLInputElement>('input[id$="name"]')!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
const addFile = async () => {
  await act(async () => {
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['text'], 'guide.pdf')],
    })
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
}
const question = () => document.querySelector('[role="alertdialog"]')

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  createKnowledge.mockReset()
  startUploads.mockReset()
  router = createMemoryRouter(
    [
      { path: '/knowledge/create', element: <KnowledgeCreatePage /> },
      { path: '/knowledge/:id/documents', element: <h1>Documents</h1> },
      { path: '/agents', element: <h1>Agents</h1> },
    ],
    { initialEntries: ['/knowledge/create'] },
  )
  await view.render(
    <>
      <RouterProvider router={router} />
      <AppToaster />
    </>,
  )
})
afterEach(async () => {
  runtime.value = 'python'
  await act(async () => {
    toast.dismiss()
  })
  await view.cleanup()
  router.dispose()
  vi.unstubAllGlobals()
})

it('links to workspace defaults without leaving the draft when chat is missing', async () => {
  await typeName('Reading list')
  const status = document.querySelector('form output[id$="-defaults"]')
  expect(status?.textContent).toContain(t('fields.missingChatDefault'))
  const link = status?.querySelector('a')
  expect(link?.getAttribute('href')).toBe('/settings/model-providers')
  expect(link?.target).toBe('_blank')
  expect(link?.textContent).toBe(t('fields.manageModelDefaults'))
  expect(button(t('actions.submit')).disabled).toBe(false)
  expect(createKnowledge).not.toHaveBeenCalled()
})

it('asks before chosen files or typed text are left behind', async () => {
  await addFile()
  await go('/agents')
  expect(path()).toBe('/knowledge/create')
  expect(question()?.textContent).toContain(t('leave.title'))
  await click(t('leave.stay'))
  expect(question()).toBeNull()
  expect(document.body.textContent).toContain('guide.pdf')

  await go('/agents')
  await click(t('leave.confirm'))
  expect(path()).toBe('/agents')
})

it('lets an untouched form go', async () => {
  await go('/agents')
  expect(path()).toBe('/agents')
})

it('points Go users to settings for descriptions and sends only supported fields', async () => {
  runtime.value = 'go'
  await go('/agents')
  await go('/knowledge/create')
  expect(document.querySelector('textarea[id$="-description"]')).toBeNull()
  expect(document.body.textContent).toContain(
    t('fields.descriptionAfterCreate'),
  )
  createKnowledge.mockResolvedValue({ kb_id: 'new' })
  await typeName('Manuals')
  await click(t('actions.submit'))
  expect(createKnowledge).toHaveBeenCalledOnce()
  expect(createKnowledge.mock.calls[0][0]).not.toHaveProperty('description')
  expect(path()).toBe('/knowledge/new/documents')
})
it('opens the new knowledge base for whoever waited', async () => {
  expect(document.querySelector('textarea[id$="-description"]')).not.toBeNull()
  createKnowledge.mockResolvedValue({ kb_id: 'new' })
  await typeName('Manuals')
  await click(t('actions.submit'))
  expect(question()).toBeNull()
  expect(path()).toBe('/knowledge/new/documents')
})

it('goes on without calling back whoever left, and shows the way there', async () => {
  let finish = (_: { kb_id: string; name: string }) => {}
  createKnowledge.mockReturnValue(
    new Promise((done) => {
      finish = done
    }),
  )
  await addFile()
  await click(t('actions.createAndUpload', { count: 1 }))
  await go('/agents')
  expect(question()).toBeNull()
  expect(path()).toBe('/agents')

  await act(async () => finish({ kb_id: 'new', name: 'guide (1)' }))
  await settle()
  expect(startUploads).toHaveBeenCalledOnce()
  expect(path()).toBe('/agents')
  expect(document.body.textContent).toContain(
    t('success.away', { name: 'guide (1)' }),
  )
  await click(t('success.open'))
  expect(path()).toBe('/knowledge/new/documents')
})

const typeOf = (name: string) => (name.endsWith('.png') ? 'image/png' : '')

/** Drops a folder whose files the browser is still handing over. */
const dropFolder = async (selector: string, ...names: string[]) => {
  const read = Promise.withResolvers<void>()
  const entries = names.map((name) => ({
    name,
    fullPath: `/docs/${name}`,
    isFile: true,
    isDirectory: false,
    file: (done: (file: File) => void) =>
      void read.promise.then(() =>
        done(new File(['text'], name, { type: typeOf(name) })),
      ),
  }))
  const folder = {
    name: 'docs',
    fullPath: '/docs',
    isFile: false,
    isDirectory: true,
    createReader: () => {
      const batches = [entries, []]
      return {
        readEntries: (done: (batch: unknown) => void) => done(batches.shift()),
      }
    },
  }
  await act(async () => {
    document.querySelector(selector)!.dispatchEvent(
      Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
        dataTransfer: {
          types: ['Files'],
          items: [{ kind: 'file', type: '', webkitGetAsEntry: () => folder }],
          files: [],
        },
      }),
    )
  })
  return async () => {
    read.resolve()
    await settle()
  }
}
const uploaded = () =>
  startUploads.mock.calls.flatMap(([to, files]) =>
    files.map((item: { file: File }) => `${to}: ${item.file.name}`),
  )
const leftOut = () =>
  startUploads.mock.calls.flatMap(([, , options]) => options?.rejected ?? [])

it.each([
  ['the page', 'textarea'],
  ['its area', '[data-slot="dropzone"]'],
])(
  'uploads a folder dropped on %s that is read after the knowledge base opened',
  async (_place, selector) => {
    createKnowledge.mockResolvedValue({ kb_id: 'new' })
    await addFile()
    const finishReading = await dropFolder(selector, 'late.pdf', 'setup.exe')
    await click(t('actions.createAndUpload', { count: 1 }))
    expect(path()).toBe('/knowledge/new/documents')
    expect(uploaded()).toEqual(['new: guide.pdf'])

    await finishReading()
    expect(uploaded()).toEqual(['new: guide.pdf', 'new: late.pdf'])
    expect(leftOut()).toMatchObject([{ reason: 'type' }])
  },
)

it('takes along a folder that is read while the knowledge base is being created', async () => {
  const answer = Promise.withResolvers<{ kb_id: string }>()
  createKnowledge.mockReturnValueOnce(answer.promise)
  await typeName('Manuals')
  const finishReading = await dropFolder('textarea', 'late.pdf', 'setup.exe')
  await click(t('actions.submit'))
  await finishReading()
  expect(startUploads).not.toHaveBeenCalled()
  await act(async () => answer.resolve({ kb_id: 'new' }))
  await settle()
  expect(uploaded()).toEqual(['new: late.pdf'])
  expect(leftOut()).toMatchObject([{ reason: 'type' }])
})

it('keeps such a folder on the form when nothing was created', async () => {
  const answer = Promise.withResolvers<{ kb_id: string }>()
  createKnowledge.mockReturnValueOnce(answer.promise)
  await typeName('Manuals')
  const finishReading = await dropFolder('textarea', 'late.pdf')
  await click(t('actions.submit'))
  await act(async () => answer.reject(new Error('offline')))
  await finishReading()
  expect(startUploads).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('late.pdf')

  createKnowledge.mockResolvedValue({ kb_id: 'new' })
  await click(t('actions.createAndUpload', { count: 1 }))
  expect(uploaded()).toEqual(['new: late.pdf'])
})

it('uploads a file once that is in the list and in two such folders', async () => {
  createKnowledge.mockResolvedValue({ kb_id: 'new' })
  await addFile()
  const first = await dropFolder('textarea', 'guide.pdf', 'late.pdf')
  const second = await dropFolder('textarea', 'late.pdf', 'last.pdf')
  await click(t('actions.createAndUpload', { count: 1 }))
  await first()
  await second()
  expect(uploaded()).toEqual([
    'new: guide.pdf',
    'new: late.pdf',
    'new: last.pdf',
  ])
  expect(leftOut()).toEqual([
    { name: 'guide.pdf', reason: 'duplicate' },
    { name: 'late.pdf', reason: 'duplicate' },
  ])
})

it('sends nothing for a person who has signed out meanwhile', async () => {
  const signedIn = useAuthStore.getState()
  useAuthStore.setState({ user: { id: 'anna' } as never })
  try {
    createKnowledge.mockResolvedValue({ kb_id: 'new' })
    await addFile()
    const finishReading = await dropFolder('textarea', 'late.pdf', 'setup.exe')
    await click(t('actions.createAndUpload', { count: 1 }))
    useAuthStore.setState({ user: { id: 'ben' } as never })
    await finishReading()
    expect(uploaded()).toEqual(['new: guide.pdf'])
    expect(leftOut()).toEqual([])
  } finally {
    useAuthStore.setState(signedIn)
  }
})

it('keeps no preview of an image that is read after the page is gone', async () => {
  const shown = new Set<string>()
  const create = vi.fn(() => {
    shown.add(`blob:${shown.size}`)
    return [...shown].at(-1)!
  })
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: create,
      revokeObjectURL: (url: string) => shown.delete(url),
    }),
  )
  const answer = Promise.withResolvers<{ kb_id: string }>()
  createKnowledge.mockReturnValueOnce(answer.promise)
  await typeName('Manuals')
  const inTime = await dropFolder('textarea', 'in-time.png')
  const finishReading = await dropFolder('textarea', 'late.png')
  await inTime()
  expect(shown.size).toBe(1)
  await click(t('actions.createAndUpload', { count: 1 }))
  await go('/agents')
  await finishReading()
  await act(async () => answer.resolve({ kb_id: 'new' }))
  await settle()
  expect(uploaded()).toEqual(['new: in-time.png', 'new: late.png'])
  expect(create).toHaveBeenCalledOnce()
  expect(shown.size).toBe(0)
})

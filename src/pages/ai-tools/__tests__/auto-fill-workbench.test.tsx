import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import type { Action } from 'sonner'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppShell } from '@/components/layout/app-shell'
import { documentAPI } from '@/api/document'
import { toast } from '@/lib/toast'
import { useUIStore } from '@/stores'
import { changeLanguage } from '@/locales/i18n'
import AutoFillWorkbenchPage from '../AutoFillWorkbenchPage'

const fill = vi.fn()
const stop = vi.fn()
const fillState = vi.hoisted(() => ({ aiFilling: false, aiRawOutput: '' }))
const defaultModel = vi.hoisted(() => ({
  reference: '',
  isPending: false,
  isError: false,
}))

vi.mock('@/components/layout/sidebar-utilities', () => ({
  SidebarUtilities: () => <button>Account</button>,
}))
vi.mock('@/components/layout/SidebarConversations', () => ({
  SidebarConversations: () => null,
}))
vi.mock('@/api/document', () => ({
  documentAPI: { processDocx: vi.fn(), fillDocx: vi.fn() },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/hooks/use-mcp-request', () => ({
  useFetchMCPServers: () => ({ data: { mcp_servers: [] }, isFetching: false }),
}))
vi.mock('@/hooks/use-model-selector-request', () => ({
  useModelSelectorRequest: () => ({ myLLMs: {}, modelRequest: {} }),
}))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => defaultModel,
}))
vi.mock('@/components/chat/ChatModelSelector', () => ({
  ChatModelSelector: ({ onSelect }: { onSelect: (name: string) => void }) => (
    <button type="button" onClick={() => onSelect('model-a')}>
      Pick model
    </button>
  ),
}))
vi.mock(
  '@/components/knowledge/document-preview/components/docx-document',
  () => ({
    renderDocxDocument: vi.fn(async () => '<p>Rendered</p>'),
    setPreviewMarks: () => {},
    stepDocxZoom: (zoom: number, direction: 1 | -1) => zoom + direction * 25,
  }),
)
vi.mock('../ref/use-structured-ai-fill', () => ({
  useStructuredAIFill: () => ({ ...fillState, fill, stop }),
}))

let container: HTMLDivElement
let root: Root
let router: ReturnType<typeof createMemoryRouter>

const header = () =>
  container.querySelector<HTMLElement>('[data-main-task-area]')!
    .previousElementSibling as HTMLElement
const currentStep = () =>
  header().querySelector('[aria-current="step"]')?.textContent
const buttonByText = (scope: ParentNode, text: string) =>
  Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).find(
    (button) => button.textContent?.trim() === text,
  )!
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: query === '(min-width: 48rem)' || query === '(min-width: 64rem)',
    }),
  )
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
  fill.mockReset().mockResolvedValue({ name: 'Ada' })
  fillState.aiFilling = false
  fillState.aiRawOutput = ''
  stop.mockReset()
  defaultModel.reference = ''
  vi.mocked(documentAPI.processDocx).mockResolvedValue({
    placeholders: { name: '' },
    file: btoa('docx'),
  } as never)
  useUIStore.setState({ sidebarCollapsed: false })
  await changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  router = createMemoryRouter(
    [
      {
        path: '/tools/auto-fill',
        element: (
          <AppShell>
            <AutoFillWorkbenchPage />
          </AppShell>
        ),
      },
      { path: '*', element: <p>elsewhere</p> },
    ],
    { initialEntries: ['/tools/auto-fill'] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

const upload = async () => {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
  const file = new File(['docx'], 'contract.docx', {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  await act(async () => {
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await settle()
  await settle()
}

it('puts the title and step bar in the card header and keeps help inside one drop zone', async () => {
  expect(header().querySelector('h1')?.textContent).toBe('Auto-fill')
  expect(
    header().querySelector('ol[aria-label="Auto-fill progress"]'),
  ).not.toBeNull()
  expect(currentStep()).toMatch(/Upload$/)
  const task = container.querySelector('[data-main-task-area]')!
  const zones = task.querySelectorAll('.border-dashed')
  expect(zones).toHaveLength(1)
  expect(zones[0].textContent).toContain('Word documents (.docx) up to 10 MB.')
  expect(zones[0].textContent).toContain('{{field name}}')
  expect(task.innerHTML).not.toMatch(/bg-linear|from-violet|rounded-2xl/)
  // Only react-dropzone's hidden file input carries an inline style.
  expect(task.querySelector('[style]:not(input[type="file"])')).toBeNull()
})

it('moves to the fill step after upload and sends the typed supplement with AI fill', async () => {
  await upload()
  expect(documentAPI.processDocx).toHaveBeenCalledOnce()
  expect(currentStep()).toMatch(/Fill in$/)
  expect(header().textContent).toContain('Upload (done)')
  expect(
    container.querySelector('label[for="placeholder-name"]'),
  ).not.toBeNull()

  await act(async () => buttonByText(container, 'Settings').click())
  const dialog = document.querySelector<HTMLElement>('dialog[open]')!
  expect(dialog.querySelector('h2')?.textContent).toBe('AI fill settings')
  await act(async () => buttonByText(dialog, 'Pick model').click())
  const promptTab = Array.from(
    dialog.querySelectorAll<HTMLElement>('[role="tab"]'),
  ).find((tab) => tab.textContent === 'Prompt')!
  await act(async () => {
    promptTab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    promptTab.focus()
  })
  const supplement = Array.from(dialog.querySelectorAll('textarea')).find(
    (area) => area.placeholder.startsWith('Details sent'),
  )!
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!
    setter.call(supplement, 'Name is Ada')
    supplement.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => buttonByText(dialog, 'Done').click())
  expect(document.querySelector('dialog[open]')).toBeNull()

  await act(async () => buttonByText(container, 'AI fill').click())
  expect(fill).toHaveBeenCalledOnce()
  const request = fill.mock.calls[0][0]
  expect(request.llm_name).toBe('model-a')
  expect(request.messages[0].content).toContain('"name": ""')
  expect(request.messages[0].content).toContain(
    'Additional information: Name is Ada',
  )
  expect(
    container.querySelector<HTMLInputElement>('#placeholder-name')?.value,
  ).toBe('Ada')
})

it('marks the upload with a Word tile and gives the page its tool identity', async () => {
  expect(header().querySelector('[data-slot="entity-avatar"]')).not.toBeNull()
  const zone = container.querySelector('[data-main-task-area] .border-dashed')!
  expect(
    zone
      .querySelector('[data-slot="file-kind-tile"]')
      ?.getAttribute('data-kind'),
  ).toBe('doc')
})

it('shimmers a status line only while AI fills the fields', async () => {
  await upload()
  const status = () =>
    container.querySelector<HTMLOutputElement>('output[aria-live="polite"]')!
  expect(status().textContent).toBe('')
  expect(container.querySelector('.text-shimmer')).toBeNull()

  fillState.aiFilling = true
  fillState.aiRawOutput = '{"name": "A'
  // Any state change re-renders with the hook's new values.
  await act(async () => buttonByText(container, 'JSON').click())
  await act(async () => {
    const tab = Array.from(
      container.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((item) => item.textContent === 'JSON')!
    tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    tab.focus()
  })
  expect(status().dataset.aiFilling).toBe('true')
  expect(status().querySelector('.text-shimmer')?.textContent).toBe(
    'AI is filling in 1 field…',
  )
  expect(
    container.querySelector('details summary .text-shimmer')?.textContent,
  ).toBe('AI raw output')
})

const field = (name: string) =>
  container.querySelector<HTMLInputElement>(`[id="placeholder-${name}"]`)!
const type = async (
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(element),
      'value',
    )!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
const status = () =>
  container.querySelector<HTMLOutputElement>('output[aria-live="polite"]')!
const noteOf = (name: string) =>
  (field(name).getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
const aiFill = async () => {
  await act(async () => buttonByText(container, 'AI fill').click())
  await settle()
}

it('merges the AI answer into the form, with one undo for all of it', async () => {
  defaultModel.reference = 'workspace-model'
  vi.mocked(documentAPI.processDocx).mockResolvedValue({
    placeholders: { party: '', amount: '', city: '' },
    file: btoa('docx'),
  } as never)
  fill.mockResolvedValue({ party: 'Acme Ltd', amount: '120000' })
  await upload()
  await type(field('party'), 'My own text')
  await type(field('city'), 'Shanghai')
  await aiFill()

  // Nobody chose a model, so the workspace default answers.
  expect(fill.mock.calls[0][0].llm_name).toBe('workspace-model')
  expect(field('party').value).toBe('My own text')
  expect(noteOf('party')).toBe('AI suggests Acme Ltd')
  expect(field('amount').value).toBe('120000')
  expect(noteOf('amount')).toBe('Filled by AI')
  expect(field('city').value).toBe('Shanghai')
  expect(status().textContent).toBe(
    'AI filled in 1 field, 1 differs from yours',
  )

  await act(async () =>
    container
      .querySelector<HTMLButtonElement>(
        '[aria-label="Use the AI suggestion for party"]',
      )!
      .click(),
  )
  expect(field('party').value).toBe('Acme Ltd')
  expect(document.activeElement).toBe(field('party'))
  expect(status().textContent).toBe('AI filled in 2 fields')

  await act(async () => buttonByText(container, 'Undo AI fill').click())
  expect(['party', 'amount', 'city'].map((name) => field(name).value)).toEqual([
    'My own text',
    '',
    'Shanghai',
  ])
  expect(container.textContent).not.toContain('Filled by AI')
  expect(status().textContent).toBe('The AI fill was undone')
  expect(document.activeElement).toBe(buttonByText(container, 'AI fill'))
})

it('says AI had nothing to add only when that is so', async () => {
  defaultModel.reference = 'workspace-model'
  await upload()
  await aiFill()
  expect(status().textContent).toBe('AI filled in 1 field')
  await type(field('name'), 'Ada Lovelace')
  expect(status().textContent).toBe('')

  await aiFill()
  expect(status().textContent).toBe('1 differs from yours')
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>(
        '[aria-label="Dismiss the AI suggestion for name"]',
      )!
      .click(),
  )
  expect(status().textContent).toBe('')

  fill.mockResolvedValue({ name: '' })
  await aiFill()
  expect(status().textContent).toBe('AI had nothing to add')
})

it('asks before another document or page drops the values', async () => {
  await upload()
  await act(async () => buttonByText(container, 'Back').click())
  expect(currentStep()).toMatch(/Upload$/)

  await upload()
  await type(field('name'), 'Ada')
  const question = () => document.querySelector('[role="alertdialog"]')
  await act(async () => buttonByText(container, 'Back').click())
  await act(async () => buttonByText(question()!, 'Keep editing').click())
  expect(field('name').value).toBe('Ada')

  await act(async () => router.navigate('/elsewhere'))
  expect(question()).not.toBeNull()
  await act(async () => buttonByText(question()!, 'Keep editing').click())
  expect(field('name').value).toBe('Ada')

  await act(async () => buttonByText(container, 'Back').click())
  await act(async () => buttonByText(question()!, 'Discard').click())
  expect(currentStep()).toMatch(/Upload$/)
})

it('brings cleared values back without touching newer ones', async () => {
  vi.mocked(documentAPI.processDocx).mockResolvedValue({
    placeholders: { party: '', city: '' },
    file: btoa('docx'),
  } as never)
  await upload()
  await type(field('party'), 'Acme')
  await type(field('city'), 'Shanghai')
  await act(async () =>
    container
      .querySelector<HTMLButtonElement>('[aria-label="Clear all fields"]')!
      .click(),
  )
  expect(field('party').value).toBe('')
  await type(field('city'), 'Beijing')
  const action = vi.mocked(toast.success).mock.lastCall?.[1]?.action as Action
  await act(async () => action.onClick({} as never))
  expect(field('party').value).toBe('Acme')
  expect(field('city').value).toBe('Beijing')
})

it('keeps what is typed while AI is still answering', async () => {
  defaultModel.reference = 'workspace-model'
  await upload()
  let answer!: (value: Record<string, string>) => void
  fill.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  await aiFill()
  await type(field('name'), 'Grace')
  await act(async () => answer({ name: 'Ada' }))
  expect(field('name').value).toBe('Grace')
  expect(noteOf('name')).toBe('AI suggests Ada')
})

it('turns the AI button into a stop button while it is filling', async () => {
  defaultModel.reference = 'workspace-model'
  await upload()
  fillState.aiFilling = true
  await type(field('name'), 'x')
  // Generating is not what is going on.
  expect(buttonByText(container, 'Generate document')).toBeDefined()
  await act(async () => buttonByText(container, 'Stop').click())
  expect(stop).toHaveBeenCalledOnce()
})

it('keeps the values on the way to the result and back', async () => {
  vi.mocked(documentAPI.fillDocx).mockResolvedValue({ file: btoa('done') })
  await upload()
  await type(field('name'), 'Ada')
  await act(async () => buttonByText(container, 'Generate document').click())
  await settle()
  expect(vi.mocked(documentAPI.fillDocx).mock.calls[0][1]).toEqual({
    name: 'Ada',
  })
  await act(async () => buttonByText(container, 'Back to editing').click())
  expect(field('name').value).toBe('Ada')
})

it('gives up a document that is still generated when another one is taken', async () => {
  await upload()
  let answer = (_: { file: string }) => {}
  vi.mocked(documentAPI.fillDocx).mockReturnValue(
    new Promise((resolve) => {
      answer = resolve
    }) as never,
  )
  await act(async () => buttonByText(container, 'Generate document').click())
  await act(async () => buttonByText(container, 'Back').click())
  expect(currentStep()).toContain('Upload')
  const dropZone = () =>
    container.querySelector<HTMLInputElement>('input[type="file"]')!
  expect(dropZone().disabled).toBe(false)

  vi.mocked(toast.success).mockClear()
  await act(async () => answer({ file: btoa('filled') }))
  expect(currentStep()).toContain('Upload')
  expect(dropZone()).toBeTruthy()
  expect(toast.success).not.toHaveBeenCalled()
})

it('refuses JSON it cannot read instead of using older values', async () => {
  defaultModel.reference = 'workspace-model'
  vi.mocked(documentAPI.fillDocx).mockClear()
  await upload()
  const tab = Array.from(
    container.querySelectorAll<HTMLElement>('[role="tab"]'),
  ).find((item) => item.textContent === 'JSON')!
  await act(async () => tab.click())
  const json = () => container.querySelector<HTMLTextAreaElement>('textarea')!
  await type(json(), '{"name": "Ada", "age": 36}')
  expect(json().getAttribute('aria-invalid')).toBeNull()
  await type(json(), '{"name": "Ada", ')
  expect(json().getAttribute('aria-invalid')).toBe('true')
  await aiFill()
  await act(async () => buttonByText(container, 'Generate document').click())
  expect(fill).not.toHaveBeenCalled()
  expect(documentAPI.fillDocx).not.toHaveBeenCalled()

  await type(json(), '{"name": "Ada", "age": 36}')
  await act(async () => buttonByText(container, 'Generate document').click())
  expect(vi.mocked(documentAPI.fillDocx).mock.calls[0][1]).toEqual({
    name: 'Ada',
    age: 36,
  })
})

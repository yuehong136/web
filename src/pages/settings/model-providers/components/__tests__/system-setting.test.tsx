import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SystemSetting } from '../system-setting'
import { modelProviderKeys } from '@/hooks/use-model-provider-request'
import { apiClient } from '@/api/client'
import type { SelectWithSearchProps } from '@/components/ui/select-with-search'
import i18n, { setProductLanguage } from '@/locales/i18n'
const fixtureId = (index: number) => index.toString(16).padStart(32, 'a')
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  defaults: vi.fn(),
  builtin: vi.fn(),
  update: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
vi.mock('@/api/team', () => ({ teamAPI: { getTenantInfo: mocks.get } }))
vi.mock('@/api/llm-providers', () => ({
  modelProvidersAPI: {
    defaultSelections: mocks.defaults,
    setDefault: mocks.update,
    setBuiltinEmbedding: mocks.builtin,
  },
}))
vi.mock('@/lib/toast', () => ({
  toast: { success: mocks.success, error: mocks.error },
}))
vi.mock('@/hooks/use-llm-request', () => ({
  llmKeys: { all: ['llm'] },
  useFetchMyLLMs: () => ({
    myLLMs: {
      Provider: {
        tags: '',
        llm: [
          {
            id: fixtureId(1),
            reference: fixtureId(1),
            name: 'same',
            instance_name: 'a',
            type: 'chat',
            used_token: 0,
            status: '1',
          },
          {
            id: fixtureId(2),
            reference: fixtureId(2),
            name: 'same',
            instance_name: 'b',
            type: 'chat',
            used_token: 0,
            status: '1',
          },
          {
            id: fixtureId(8),
            reference: fixtureId(8),
            name: 'model@rev',
            instance_name: 'east-2',
            type: 'chat',
            used_token: 0,
          },
          {
            id: fixtureId(3),
            reference: fixtureId(3),
            name: 'ocr',
            type: 'ocr',
            used_token: 0,
            status: '1',
          },
          {
            id: fixtureId(4),
            reference: fixtureId(4),
            name: 'disabled',
            instance_name: 'a',
            type: 'chat',
            used_token: 0,
            status: '0',
          },
          {
            id: fixtureId(5),
            reference: fixtureId(5),
            name: 'vision-only',
            instance_name: 'a',
            type: 'image2text',
            used_token: 0,
            status: '1',
          },
          {
            id: fixtureId(6),
            reference: fixtureId(6),
            name: 'configured-embedding',
            type: 'embedding',
            used_token: 0,
            status: '1',
          },
        ],
      },
    },
    isError: false,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/components/ui/select-with-search', () => ({
  SelectWithSearch: (props: SelectWithSearchProps) => (
    <select
      aria-label={props.ariaLabel}
      value={props.value}
      disabled={props.disabled}
      onChange={(event) => props.onChange?.(event.target.value)}
    >
      <option value="">—</option>
      {props.options
        ?.flatMap((group) => group.options ?? [])
        .map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
    </select>
  ),
}))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root, container: HTMLDivElement, client: QueryClient
let defaults: {
  model_type: string
  model_id: string
  enable: boolean
  model_name: string
  model_provider: string
  model_instance: string
}[]
const settle = () => new Promise((resolve) => setTimeout(resolve, 10))
const select = (kind: string) =>
  container.querySelector<HTMLSelectElement>(
    `select[aria-label="${i18n.t(`settings.models.defaultFields.${kind}.label`)}"]`,
  )!
const button = (label: string) =>
  [...container.querySelectorAll('button')].find(
    (element) => element.textContent?.trim() === i18n.t(label),
  )
/** Picks a model for a use; the choice is saved at once. */
const choose = async (kind: string, value: string) => {
  await act(async () => {
    select(kind).value = value
    select(kind).dispatchEvent(new Event('change', { bubbles: true }))
    await settle()
  })
  await act(settle)
}
const render = async () => {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <SystemSetting />
      </QueryClientProvider>,
    )
    await settle()
  })
  await act(settle)
}
beforeEach(async () => {
  Object.values(mocks).forEach((mock) => mock.mockReset())
  apiClient.setAuthToken('owner-a')
  await setProductLanguage('en-US')
  defaults = [
    {
      model_type: 'chat',
      model_id: fixtureId(1),
      enable: true,
      model_name: 'same',
      model_provider: 'Provider',
      model_instance: 'a',
    },
  ]
  mocks.get.mockResolvedValue({
    tenant_id: 'owner-a',
    name: 'Fixture',
    llm_id: 'old-name@Provider',
    parser_ids: '',
  })
  mocks.defaults.mockImplementation(async () => ({ models: defaults }))
  mocks.update.mockImplementation(async (type: string, id: string) => {
    defaults = defaults.filter((row) => row.model_type !== type)
    if (id)
      defaults.push({
        model_type: type,
        model_id: id,
        enable: true,
        model_name: 'configured',
        model_provider: 'Provider',
        model_instance: 'default',
      })
    return true
  })
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  apiClient.setAuthToken(null)
  vi.restoreAllMocks()
})
it('uses opaque identities for two same-named instances, exposes OCR, and saves each choice as it is made', async () => {
  await render()
  expect(select('chat').value).toBe(fixtureId(1))
  expect(select('chat').textContent).toContain('same · b')
  expect(container.textContent).not.toContain('disabled')
  expect(select('chat').textContent).not.toContain('vision-only')
  expect(select('ocr')).toBeTruthy()
  expect(button('common.save')).toBeUndefined()
  await choose('chat', fixtureId(2))
  expect(mocks.update.mock.calls).toEqual([['chat', fixtureId(2)]])
  await choose('ocr', fixtureId(3))
  expect(mocks.update.mock.calls).toEqual([
    ['chat', fixtureId(2)],
    ['ocr', fixtureId(3)],
  ])
  expect(select('chat').value).toBe(fixtureId(2))
  expect(container.textContent).toContain(
    i18n.t('settings.models.defaultsSaved'),
  )
  await choose('ocr', '')
  expect(mocks.update).toHaveBeenLastCalledWith('ocr', '')
})
it('writes quick successive choices in order, one use per request', async () => {
  await render()
  await act(async () => {
    for (const [kind, value] of [
      ['chat', fixtureId(2)],
      ['ocr', fixtureId(3)],
    ]) {
      select(kind).value = value
      select(kind).dispatchEvent(new Event('change', { bubbles: true }))
    }
    await settle()
  })
  await act(settle)
  expect(mocks.update.mock.calls).toEqual([
    ['chat', fixtureId(2)],
    ['ocr', fixtureId(3)],
  ])
})
it('keeps a newer selection visible while the previous write refreshes the same default', async () => {
  await render()
  const first = Promise.withResolvers<void>()
  const last = Promise.withResolvers<void>()
  mocks.update
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(last.promise)
  await choose('chat', fixtureId(2))
  await choose('chat', fixtureId(1))
  expect(mocks.update).toHaveBeenCalledTimes(1)
  await act(async () => {
    defaults = [{ ...defaults[0], model_id: fixtureId(2) }]
    first.resolve()
    await settle()
  })
  await act(settle)
  expect(mocks.update.mock.calls).toEqual([
    ['chat', fixtureId(2)],
    ['chat', fixtureId(1)],
  ])
  expect(select('chat').value).toBe(fixtureId(1))
  await act(async () => {
    defaults = [{ ...defaults[0], model_id: fixtureId(1) }]
    last.resolve()
    await settle()
  })
  await act(settle)
  expect(select('chat').value).toBe(fixtureId(1))
  expect(container.textContent).toContain(
    i18n.t('settings.models.defaultsSaved'),
  )
  await act(async () => {
    button('settings.models.defaultsUndo')!.click()
    await settle()
  })
  await act(settle)
  expect(mocks.update).toHaveBeenLastCalledWith('chat', fixtureId(2))
})
it('does not retry a superseded failure after a newer choice has saved', async () => {
  await render()
  const first = Promise.withResolvers<void>()
  mocks.update.mockReturnValueOnce(first.promise)
  await choose('chat', fixtureId(2))
  await choose('chat', fixtureId(1))
  await act(async () => {
    first.reject(Error('first save failed'))
    await settle()
  })
  await act(settle)
  expect(mocks.update.mock.calls).toEqual([
    ['chat', fixtureId(2)],
    ['chat', fixtureId(1)],
  ])
  expect(select('chat').value).toBe(fixtureId(1))
  expect(button('common.retry')).toBeUndefined()
  expect(container.textContent).toContain(
    i18n.t('settings.models.defaultsSaved'),
  )
})
it('keeps a failed choice retryable after saving another use', async () => {
  await render()
  mocks.update.mockRejectedValueOnce(Error('chat failed'))
  await choose('chat', fixtureId(2))
  await choose('ocr', fixtureId(3))
  expect(select('chat').value).toBe(fixtureId(2))
  expect(select('ocr').value).toBe(fixtureId(3))
  expect(button('common.retry')).toBeTruthy()
  await act(async () => {
    button('common.retry')!.click()
    await settle()
  })
  await act(settle)
  expect(mocks.update.mock.calls).toEqual([
    ['chat', fixtureId(2)],
    ['ocr', fixtureId(3)],
    ['chat', fixtureId(2)],
  ])
  expect(button('common.retry')).toBeUndefined()
})
it('undoes the last saved choice by saving what it replaced', async () => {
  await render()
  expect(button('settings.models.defaultsUndo')).toBeUndefined()
  await choose('chat', fixtureId(2))
  await act(async () => {
    button('settings.models.defaultsUndo')!.click()
    await settle()
  })
  await act(settle)
  expect(mocks.update).toHaveBeenLastCalledWith('chat', fixtureId(1))
  expect(select('chat').value).toBe(fixtureId(1))
  // Undoing is not itself undoable: it would only flip back and forth.
  expect(button('settings.models.defaultsUndo')).toBeUndefined()
})
it('keeps failed selections and does not expose server errors or credential values', async () => {
  await render()
  mocks.update.mockRejectedValueOnce(Error('private-secret'))
  await choose('chat', fixtureId(2))
  expect(select('chat').value).toBe(fixtureId(2))
  expect(container.querySelector('[role="alert"]')?.textContent).toContain(
    i18n.t('settings.models.defaultsSaveFailed'),
  )
  expect(container.textContent).not.toContain('private-secret')
  expect(container.textContent).not.toContain(
    i18n.t('settings.models.defaultsSaved'),
  )
  await act(async () => {
    button('common.retry')!.click()
    await settle()
  })
  await act(settle)
  expect(mocks.update.mock.calls).toEqual([
    ['chat', fixtureId(2)],
    ['chat', fixtureId(2)],
  ])
  expect(container.querySelector('[role="alert"]')).toBeNull()
})
it('withholds defaults on a failed inventory instead of saving empty fields', async () => {
  mocks.defaults.mockRejectedValue(Error('unavailable'))
  await render()
  expect(container.querySelector('form')).toBeNull()
  expect(container.textContent).toContain(
    i18n.t('settings.models.defaultsLoadFailed'),
  )
  expect(mocks.update).not.toHaveBeenCalled()
})
it('rejects an old account continuation before touching the next account cache', async () => {
  let finish!: () => void
  mocks.update.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  await render()
  await choose('chat', fixtureId(2))
  apiClient.setAuthToken('owner-b')
  const next = { models: [{ model_type: 'chat', model_id: fixtureId(10) }] }
  client.setQueryData(modelProviderKeys.defaultSelections(), next)
  await act(async () => {
    finish()
    await settle()
  })
  expect(client.getQueryData(modelProviderKeys.defaultSelections())).toEqual(
    next,
  )
  expect(container.textContent).not.toContain(
    i18n.t('settings.models.defaultsSaved'),
  )
})

it('saves and explicitly clears OCR independently when no chat default is configured', async () => {
  defaults = []
  await render()
  await choose('ocr', fixtureId(3))
  expect(mocks.update).toHaveBeenCalledExactlyOnceWith('ocr', fixtureId(3))
})

it('clears the chat default explicitly without a prerequisite model', async () => {
  await render()
  await choose('chat', '')
  expect(mocks.update).toHaveBeenCalledExactlyOnceWith('chat', '')
})

it('shows an unregistered built-in embedding default without creating a selectable identity or writing it back', async () => {
  defaults.push({
    model_type: 'embedding',
    model_id: '',
    enable: true,
    model_name: 'tei-model',
    model_provider: 'Builtin',
    model_instance: 'default',
  })
  await render()
  expect(container.textContent).toContain(
    i18n.t('settings.models.defaultsBuiltin', {
      model: 'tei-model',
      instance: 'default',
    }),
  )
  expect(select('embedding').value).toBe('')
  expect(select('embedding').textContent).not.toContain('tei-model')
  await choose('chat', fixtureId(2))
  expect(mocks.update.mock.calls).toEqual([['chat', fixtureId(2)]])
  await choose('embedding', fixtureId(6))
  expect(container.textContent).not.toContain('tei-model')
  expect(mocks.update).toHaveBeenLastCalledWith('embedding', fixtureId(6))
})

it('flags missing and unavailable defaults as default-model rows with a warning', async () => {
  defaults = defaults.map((row) =>
    row.model_type === 'chat'
      ? { ...row, model_id: fixtureId(4), model_name: 'disabled' }
      : row,
  )
  await render()
  const row = (kind: string) =>
    [...container.querySelectorAll('[data-slot="default-model-row"]')].find(
      (element) =>
        element.textContent?.includes(
          i18n.t(`settings.models.defaultFields.${kind}.label`),
        ),
    )!
  expect(row('chat').textContent).toContain(
    i18n.t('settings.models.defaultUnavailableHint'),
  )
  expect(row('ocr').textContent).toContain(
    'Not set: text in scanned PDFs cannot be extracted.',
  )
  expect(row('ocr').querySelector('.text-warning-fg')).toBeTruthy()
  await choose('ocr', fixtureId(3))
  expect(row('ocr').textContent).toContain(
    i18n.t('settings.models.defaultFields.ocr.hint'),
  )
  expect(row('ocr').querySelector('.text-warning-fg')).toBeNull()
})

it('selects the configured TEI name and can undo and clear without inventing a registered ID', async () => {
  const choice = {
    model_type: 'embedding',
    model_id: '',
    enable: true,
    model_name: 'org/embed @rev',
    model_provider: 'Builtin',
    model_instance: 'default',
  }
  const reference = choice.model_name + '@Builtin'
  mocks.defaults.mockImplementation(async () => ({
    models: defaults,
    builtin_models: [choice],
  }))
  mocks.builtin.mockImplementation(async () => {
    defaults = [
      ...defaults.filter((row) => row.model_type !== 'embedding'),
      choice,
    ]
  })
  await render()
  expect(select('embedding').textContent).toContain(choice.model_name)
  await choose('embedding', reference)
  expect(mocks.builtin).toHaveBeenCalledExactlyOnceWith(choice.model_name)
  expect(mocks.update).not.toHaveBeenCalled()
  expect(select('embedding').value).toBe(reference)
  await choose('embedding', fixtureId(6))
  expect(mocks.update).toHaveBeenLastCalledWith('embedding', fixtureId(6))
  await act(async () => {
    button('settings.models.defaultsUndo')!.click()
    await settle()
  })
  await act(settle)
  expect(select('embedding').value).toBe(reference)
  expect(mocks.builtin).toHaveBeenCalledTimes(2)
  await choose('embedding', '')
  expect(mocks.update).toHaveBeenLastCalledWith('embedding', '')
  expect(select('embedding').value).toBe('')
})

it.each([
  ['same', 'b', fixtureId(2)],
  ['model@rev', 'east-2', fixtureId(8)],
])(
  'recovers a complete ID-less default for %s in %s and persists registered selections',
  async (name, instance, id) => {
    defaults[0] = {
      ...defaults[0],
      model_id: '',
      model_name: name,
      model_instance: instance,
    }
    await render()
    expect(select('chat').value).toBe(id)
    expect(mocks.update).not.toHaveBeenCalled()
    await choose('chat', fixtureId(1))
    await act(async () => {
      button('settings.models.defaultsUndo')!.click()
      await settle()
    })
    await act(settle)
    expect(mocks.update.mock.calls).toEqual([
      ['chat', fixtureId(1)],
      ['chat', id],
    ])
    client.clear()
    await render()
    expect(select('chat').value).toBe(id)
  },
)
it.each([
  { model_id: fixtureId(1), enable: false },
  { model_id: '', model_instance: 'missing' },
  { model_id: '', model_name: 'disabled' },
  { model_id: '', model_name: 'vision-only' },
  { model_id: '', model_provider: 'Other' },
  { model_id: '', model_instance: '' },
  { model_id: '', model_provider: '__proto__' },
])('only clears an unavailable default explicitly: %j', async (custom) => {
  defaults[0] = { ...defaults[0], ...custom }
  await render()
  expect(select('chat').value).toBe('')
  expect(container.textContent).toContain(
    i18n.t('settings.models.defaultUnavailableHint'),
  )
  await choose('ocr', fixtureId(3))
  expect(mocks.update.mock.calls).toEqual([['ocr', fixtureId(3)]])
  await act(async () => {
    button('common.clear')!.click()
    await settle()
  })
  await act(settle)
  expect(mocks.update.mock.calls).toEqual([
    ['ocr', fixtureId(3)],
    ['chat', ''],
  ])
  expect(button('common.clear')).toBeUndefined()
  expect(button('settings.models.defaultsUndo')).toBeUndefined()
})

it('opens setup guidance independently of saved choices and provider credentials', async () => {
  await render()
  const links = container.querySelectorAll('a')
  expect(links.length).toBe(1)
  const guide = links[0]
  expect(guide.textContent).toContain(i18n.t('settings.models.defaultsGuide'))
  expect(guide.href).toBe('https://ragflow.io/docs/llm_api_key_setup')
  expect(guide.closest('button')).toBeNull()
  expect(guide.tabIndex).toBe(0)
  guide.addEventListener('click', (event) => event.preventDefault())
  guide.click()
  expect(mocks.update).not.toHaveBeenCalled()
  expect(select('chat').value).toBe(fixtureId(1))
  expect(select('embedding').value).toBe('')
  expect(
    container.querySelector('[data-slot="default-model-row"] span[title]'),
  ).toBeNull()
})

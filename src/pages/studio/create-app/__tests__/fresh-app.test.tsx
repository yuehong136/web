import { act, useLayoutEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { dialogAPI } from '@/api/dialog'
import { llmAPI } from '@/api/llm'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { dialogKeys } from '@/hooks/use-dialog-apps'
import { setProductLanguage } from '@/locales/i18n'
import { createInitialConfig } from '../constants'
import {
  useCreateAppPage,
  type CreateAppPageController,
} from '../hooks/use-create-app-page'
import { buildChatSaveRequest } from '../save-payload'

type Detail = Awaited<ReturnType<typeof dialogAPI.getDetail>>
const app = (systemPrompt: string) =>
  ({
    ...buildChatSaveRequest(
      {
        ...createInitialConfig({ name: 'Help desk' }),
        llm_id: 'model-1',
        systemPrompt,
      },
      '',
    ),
    id: 'app-1',
    kb_ids: [],
  }) as unknown as Detail

const view = createReactHarness()
let client: QueryClient
let editor: CreateAppPageController
function Editor() {
  const controller = useCreateAppPage()
  useLayoutEffect(() => {
    editor = controller
  }, [controller])
  return null
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  vi.spyOn(llmAPI, 'getMyLLMs').mockResolvedValue({})
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 300_000 } },
  })
})
afterEach(async () => {
  await view.cleanup()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const open = () => {
  // Saving sends the whole app, so an old copy would undo later changes.
  client.setQueryData(dialogKeys.detail('app-1'), app('Old prompt'))
  return view.render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/studio/create-app?dialog_id=app-1']}>
        <Editor />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const settled = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    check()
  })

it('edits the app as it is now, not as another page read it before', async () => {
  let answer!: (detail: Detail) => void
  const read = vi
    .spyOn(dialogAPI, 'getDetail')
    .mockReturnValue(new Promise((resolve) => (answer = resolve)))
  await open()
  expect(read).toHaveBeenCalledExactlyOnceWith('app-1')
  expect(editor.initialLoading).toBe(true)
  await act(async () => answer(app('New prompt')))
  await settled(() => expect(editor.initialLoading).toBe(false))
  expect(editor.config.systemPrompt).toBe('New prompt')
  expect(editor.isDirty).toBe(false)
})

it('does not open the old copy when the app cannot be read', async () => {
  const read = vi
    .spyOn(dialogAPI, 'getDetail')
    .mockRejectedValueOnce(new APIError(502, 'HTTP_502', 'Bad gateway'))
  await open()
  await settled(() => expect(editor.initialError).toBe(true))
  expect(editor.initialLoading).toBe(false)
  expect(editor.savedConfig).toBeNull()
  expect(editor.config.systemPrompt).not.toBe('Old prompt')

  // Retry shows that it is at work, and then the app as it is now.
  let answer!: (detail: Detail) => void
  read.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  await act(async () => void editor.retryLoad())
  await settled(() => expect(editor.initialLoading).toBe(true))
  expect(editor.initialError).toBe(false)
  await act(async () => answer(app('New prompt')))
  await settled(() => expect(editor.initialLoading).toBe(false))
  expect(editor.config.systemPrompt).toBe('New prompt')
  expect(editor.isDirty).toBe(false)
})

it('requires a unique trimmed variable name independently of whether the value is optional', async () => {
  vi.spyOn(dialogAPI, 'getDetail').mockResolvedValue(app('Variables'))
  const save = vi.spyOn(dialogAPI, 'updateChat')
  await open()
  await settled(() => expect(editor.initialLoading).toBe(false))
  const add = async (key: string, optional: boolean) => {
    await act(async () => editor.setVariableForm({ key, optional }))
    let error: ReturnType<typeof editor.handleAddVariable>
    await act(async () => {
      error = editor.handleAddVariable()
    })
    return error!
  }
  expect(await add('    ', true)).toBe('variableRequired')
  expect(editor.isDirty).toBe(false)
  expect(await add(' project ', true)).toBeUndefined()
  expect(await add('project', false)).toBe('variableExists')
  expect(await add('target', false)).toBeUndefined()
  expect(editor.config.prompt_config.parameters).toEqual([
    { key: 'project', optional: true },
    { key: 'target', optional: false },
  ])
  expect(editor.variableForm.key).toBe('')
  expect(save).not.toHaveBeenCalled()
})

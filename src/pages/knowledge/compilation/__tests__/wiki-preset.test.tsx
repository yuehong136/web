import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { WikiPreset, type WikiLayout } from '../wiki-preset'

const { render, cleanup } = createReactHarness()
let client: QueryClient
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  })
  client.setQueryData(compilationKeys.wikiPresets(), [])
})
afterEach(async () => {
  await cleanup()
  client.clear()
  vi.unstubAllGlobals()
})

async function mount(config: Record<string, unknown>) {
  const update = vi.fn()
  function Editor() {
    const [draft, changeDraft] = useState<WikiLayout>()
    return (
      <WikiPreset
        config={config}
        update={update}
        draft={draft}
        changeDraft={changeDraft}
      />
    )
  }
  await render(
    <QueryClientProvider client={client}>
      <Editor />
    </QueryClientProvider>,
  )
  const input = (suffix: string) =>
    document.querySelector<HTMLTextAreaElement>(
      'textarea[id$="-' + suffix + '"]',
    )!
  return {
    update,
    instruction: input('instruction'),
    page: input('example'),
    toggle: () =>
      act(async () =>
        document.querySelector<HTMLButtonElement>('[role=checkbox]')!.click(),
      ),
  }
}

it('keeps all paragraphs of an existing page example together without guessing an instruction', async () => {
  const example = 'Title\n\n  Preface  \n\n    Code block\n'
  const { instruction, page, toggle, update } = await mount({ example })
  expect(instruction.value).toBe('')
  expect(page.value).toBe(example)
  await toggle()
  expect(instruction.disabled).toBe(true)
  expect(update).toHaveBeenLastCalledWith({ instruction: '', example: '' })
  await toggle()
  expect(update).toHaveBeenLastCalledWith({ instruction: '', example })
})

it('edits a resizable multi-paragraph instruction independently of the page and extraction rules', async () => {
  const config = {
    instruction: 'First\n\nSecond',
    example: 'Page\n\nBody',
    global_rules: 'Keep sources',
  }
  const { instruction, page, toggle, update } = await mount(config)
  expect(instruction.rows).toBeGreaterThanOrEqual(8)
  expect(instruction.classList.contains('resize-y')).toBe(true)
  expect(instruction.value).toBe(config.instruction)
  const next = 'Instructions\n\nExceptions\n\nFormatting'
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(instruction, next)
    instruction.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(update).toHaveBeenLastCalledWith({ ...config, instruction: next })
  await toggle()
  await toggle()
  expect(instruction.value).toBe(next)
  expect(page.value).toBe(config.example)
  expect(update).toHaveBeenLastCalledWith({ ...config, instruction: next })
})

it('keeps the mode independent of writing layout and extraction rules', async () => {
  const config = {
    mode: 'topic',
    instruction: 'Keep names',
    example: 'Overview',
    global_rules: 'Cite evidence',
  }
  const { toggle, update } = await mount(config)
  await toggle()
  expect(update).toHaveBeenLastCalledWith({
    ...config,
    instruction: '',
    example: '',
  })
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('[role=radio][value=entity]')!
      .click(),
  )
  expect(update).toHaveBeenLastCalledWith({ ...config, mode: 'entity' })
})

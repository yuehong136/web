import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import type { MyLLMProvider } from '@/stores/model'
import { LLMLabelCard } from '../card'

const WITHOUT_TOOLS = 'a'.repeat(32)
const WITH_TOOLS = 'b'.repeat(32)
const model = (id: string, name: string, is_tools: boolean) => ({
  id,
  name,
  type: 'chat' as const,
  model_types: ['chat' as const],
  used_token: 0,
  status: '1' as const,
  is_tools,
})
const myLLMs: MyLLMProvider = {
  OpenAI: {
    tags: 'LLM',
    llm: [
      model(WITHOUT_TOOLS, 'gpt-6.2-astra', false),
      model(WITH_TOOLS, 'gpt-5.4', true),
    ],
  },
}

vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs }),
}))

let root: Root
let host: HTMLDivElement

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
  await setProductLanguage('zh-CN')
})

async function mark(llmId: string, toolsAttached: boolean) {
  await act(async () =>
    root.render(<LLMLabelCard llmId={llmId} toolsAttached={toolsAttached} />),
  )
  return host.querySelector('[data-tools-unsupported]')
}

it('marks the model of a node whose tools a run would leave out', async () => {
  const shown = await mark(WITHOUT_TOOLS, true)

  expect(shown?.textContent).toBe(
    'This model has tool calling off: runs do not use the attached tools',
  )
  expect(host.textContent).toContain('gpt-6.2-astra')
})

it.each([
  ['a model with tool calling', WITH_TOOLS, true],
  ['a node with no tools attached', WITHOUT_TOOLS, false],
  ['a model the list cannot place', 'retired-model@OpenAI', true],
])('leaves %s unmarked', async (_case, llmId, toolsAttached) => {
  expect(await mark(llmId, toolsAttached)).toBeNull()
})

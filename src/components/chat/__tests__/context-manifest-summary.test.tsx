import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  ModelIdentity,
  modelMessageProps,
} from '@/components/models/model-identity'
import { getAppChatMessageParts } from '@/components/chat/app-chat-message'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createContextManifest } from '@/lib/ai-workspace/contracts'
import { setProductLanguage } from '@/locales/i18n'
import { llmKeys } from '@/hooks/use-llm-request'
import { stubChatDOM } from './chat-dom'
import { ContextManifestSummary } from '@/components/chat/context-manifest-summary'

const manifest = createContextManifest({
  scope: { identity: 'user-a', threadId: 'conversation-a' },
  messageId: 'answer-a',
  stage: 'submitted',
  resources: [
    {
      kind: 'tool',
      id: 'server-a',
      label: '真实工具名称',
      origin: 'turn',
      availability: 'unknown',
    },
  ],
})
let root: Root
let container: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  stubChatDOM()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

const trigger = () =>
  container.querySelector<HTMLButtonElement>('[data-context-stage]')!
const card = () => document.querySelector<HTMLElement>('[data-context-card]')!
const inspect = async () => {
  await act(async () => trigger().click())
  return card()
}

it('keeps a submitted snapshot read-only and distinguishes submission from actual usage', async () => {
  await setProductLanguage('en-US')
  const remove = vi.fn()
  await act(async () =>
    root.render(
      <ContextManifestSummary manifest={manifest} onRemove={remove} />,
    ),
  )
  expect(trigger().type).toBe('button')
  expect(card()).toBeNull()
  const view = await inspect()
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(view.textContent).toContain('Submitted with this turn')
  expect(view.textContent).toContain('does not confirm that the model read it')
  expect(
    view.querySelector('[data-context-availability="unknown"]')?.textContent,
  ).toContain('真实工具名称')
  expect(view.textContent).not.toContain('Used in this answer')
  expect(
    view.querySelector(
      'li button, [role="progressbar"], [data-context-activity]',
    ),
  ).toBeNull()
})

it('switches UI language without remounting the open card or replacing resource labels', async () => {
  await setProductLanguage('en-US')
  await act(async () =>
    root.render(<ContextManifestSummary manifest={manifest} />),
  )
  const view = await inspect()
  await act(async () => setProductLanguage('zh-CN'))
  expect(card()).toBe(view)
  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(view.textContent).toContain('真实工具名称')
  expect(view.textContent).toContain('随本轮提交')
  expect(view.textContent).not.toContain('chat.aiWorkspace')
})

it('only permits editable draft items, even while rendering a mixture of resource types', async () => {
  await setProductLanguage('en-US')
  const onRemove = vi.fn()
  const resource = manifest.resources[0]
  const draft = createContextManifest({
    ...manifest,
    stage: 'selected',
    resources: [
      resource,
      {
        ...resource,
        kind: 'file',
        id: 'local',
        label: 'Draft.pdf',
        availability: 'failed',
      },
      {
        ...resource,
        kind: 'knowledgeBase',
        id: 'kb',
        origin: 'inherited',
        label: 'Library',
      },
    ],
  })
  await act(async () =>
    root.render(
      <ContextManifestSummary manifest={draft} onRemove={onRemove} />,
    ),
  )
  const view = await inspect()
  expect(view.textContent).toContain('Selected')
  expect(view.textContent).toContain('Failed')
  expect(
    view.querySelector('[data-context-origin="inherited"] button'),
  ).toBeNull()
  const remove = view.querySelector<HTMLButtonElement>(
    '[aria-label="Remove Draft.pdf"]',
  )!
  await act(async () => remove.click())
  expect(onRemove).toHaveBeenCalledExactlyOnceWith(draft.resources[1])
  expect(document.activeElement).toBe(view.querySelector('li button'))
  const heldKey = new KeyboardEvent('keydown', {
    key: 'Enter',
    repeat: true,
    bubbles: true,
    cancelable: true,
  })
  document.activeElement!.dispatchEvent(heldKey)
  expect(heldKey.defaultPrevented).toBe(true)
  await act(async () =>
    root.render(<ContextManifestSummary manifest={draft} />),
  )
  expect(card().querySelector('li button')).toBeNull()
  await act(async () =>
    root.render(
      <ContextManifestSummary
        manifest={createContextManifest({ ...manifest, resources: [] })}
      />,
    ),
  )
  expect(container.textContent).toBe('')
  expect(card()).toBeNull()
})

it('resolves old numeric context cards and application titles with the matching provider logo', async () => {
  await setProductLanguage('en-US')
  const client = new QueryClient()
  client.setQueryData(['llm', 'myLLMs'], {
    OpenAI: {
      tags: 'chat',
      llm: [
        { id: 117, name: 'gpt-test', type: 'chat', status: '0', used_token: 0 },
      ],
    },
  })
  const modelManifest = createContextManifest({
    ...manifest,
    resources: [
      {
        kind: 'model',
        id: '117',
        label: '117',
        origin: 'turn',
        availability: 'unknown',
      },
    ],
  })
  const app = getAppChatMessageParts('assistant', {
    name: 'My app',
    llm_id: '117',
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ContextManifestSummary manifest={modelManifest} />
        <div data-app-title>{app.header}</div>
      </QueryClientProvider>,
    ),
  )
  const view = await inspect()
  expect(view.textContent).not.toContain('117')
  expect(view.querySelector('li [data-model-identity]')?.textContent).toBe(
    'gpt-test',
  )
  // OpenAI's single-colour mark is drawn as a mask in the text colour.
  expect(
    view
      .querySelector('li [data-slot="provider-logo-mask"] [aria-hidden]')
      ?.getAttribute('style'),
  ).toContain('openai.svg')
  expect(container.querySelector('[data-app-title]')?.textContent).toBe(
    'gpt-test',
  )
  expect(modelManifest.resources[0].label).toBe('117')
  await act(async () => root.render(null))
  client.clear()
})
it('never exposes an unknown numeric reference, including outside a query provider', async () => {
  await setProductLanguage('en-US')
  await act(async () =>
    root.render(<ModelIdentity reference="987654" label="987654" />),
  )
  expect(container.textContent).toBe('Saved model')
  expect(container.textContent).not.toContain('987654')
})

it('only follows the active account inventory and drops old labels on removal', async () => {
  await setProductLanguage('en-US')
  const first = new QueryClient()
  const next = new QueryClient()
  const inventory = (name: string) => ({
    OpenAI: {
      tags: 'chat',
      llm: [{ id: 117, name, type: 'chat', used_token: 0 }],
    },
  })
  const key = llmKeys.myLLMs()
  const render = (client: QueryClient) => (
    <QueryClientProvider client={client}>
      <ModelIdentity reference="117" />
    </QueryClientProvider>
  )
  first.setQueryData(key, inventory('First account'))
  const reads = vi.spyOn(first, 'getQueryData')
  await act(async () => root.render(render(first)))
  expect(container.textContent).toBe('First account')

  reads.mockClear()
  await act(async () => {
    first.setQueryData(['dialog', 'detail', 'app'], {})
    first.setQueryData([...key, 'details'], inventory('Different query'))
  })
  expect(reads).not.toHaveBeenCalledWith(key)
  expect(container.textContent).toBe('First account')
  await act(async () => root.render(render(next)))
  expect(container.textContent).toBe('Saved model')
  await act(async () => {
    first.setQueryData(key, inventory('Late update'))
    next.setQueryData(key, inventory('Second account'))
  })
  expect(container.textContent).toBe('Second account')
  await act(async () => next.removeQueries({ queryKey: key, exact: true }))
  expect(container.textContent).toBe('Saved model')
  expect(container.querySelector('[data-slot="provider-logo-mask"]')).toBeNull()
  await act(async () => root.render(null))
  reads.mockRestore()
  first.clear()
  next.clear()
})

it('keeps a message snapshot when a connection disappears and when current defaults change', async () => {
  const props = modelMessageProps({
    reference: '117',
    label: 'Original model',
    provider: 'OpenAI',
  })
  const client = new QueryClient()
  client.setQueryData(['llm', 'myLLMs'], {
    DeepSeek: {
      tags: 'chat',
      llm: [{ id: 118, name: 'different-model', type: 'chat', used_token: 0 }],
    },
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        {props.header}
        {props.avatar}
      </QueryClientProvider>,
    ),
  )
  expect(container.textContent).toBe('Original model')
  expect(
    [
      ...container.querySelectorAll(
        '[data-slot="provider-logo-mask"] [aria-hidden]',
      ),
    ].filter((el) => el.getAttribute('style')?.includes('openai.svg')),
  ).toHaveLength(1)
  expect(
    getAppChatMessageParts('user', { name: 'App', llm_id: '117' }).header,
  ).toBeUndefined()
  await act(async () => root.render(null))
  client.clear()
})

it('fills old identities after metadata loads and retains the last known identity on list failure', async () => {
  const client = new QueryClient()
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ModelIdentity reference="117" />
      </QueryClientProvider>,
    ),
  )
  expect(container.textContent).toBe('Saved model')
  await act(async () => {
    client.setQueryData(['llm', 'myLLMs'], {
      OpenAI: {
        tags: 'chat',
        llm: [{ id: 117, name: 'Loaded model', type: 'chat', used_token: 0 }],
      },
    })
  })
  expect(container.textContent).toBe('Loaded model')
  await act(async () => {
    await client
      .fetchQuery({
        queryKey: ['llm', 'myLLMs'],
        queryFn: () => Promise.reject(new Error('fixture failure')),
        retry: false,
      })
      .catch(() => undefined)
  })
  expect(container.textContent).toBe('Loaded model')
  expect(
    container
      .querySelector('[data-slot="provider-logo-mask"] [aria-hidden]')
      ?.getAttribute('style'),
  ).toContain('openai.svg')
  await act(async () => root.render(null))
  client.clear()
})

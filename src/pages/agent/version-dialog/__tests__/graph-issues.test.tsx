import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import type { AgentDsl, AgentGraphNode } from '@/types/agent'
import { resetCanvasState, useCanvasState } from '../../canvas/canvas-state'
import { Publication } from '../publication'

const node = (id: string, form = {}) =>
  ({
    id,
    position: { x: 0, y: 0 },
    data: { label: id.split(':')[0], name: id.split(':')[1], form },
  }) as AgentGraphNode

/** An agent followed by a reply. */
const draft = (form = {}, content = '', more: AgentGraphNode[] = []) =>
  ({
    globals: {},
    graph: {
      nodes: [
        { ...node('Begin:Start'), id: 'begin' },
        node('Agent:Write', form),
        node('Message:Reply', { content: [content] }),
        ...more,
      ],
      edges: [
        { id: '1', source: 'begin', target: 'Agent:Write' },
        { id: '2', source: 'Agent:Write', target: 'Message:Reply' },
      ],
    },
  }) as unknown as AgentDsl

const view = createReactHarness()
const onPublish = vi.fn(async () => true)
const hideModal = vi.fn()
const render = (dsl: AgentDsl, publishedToken?: string) =>
  view.render(
    <Publication
      canvasId="canvas"
      title="Agent"
      draft={() => dsl}
      hideModal={hideModal}
      onPublish={onPublish}
      publishedToken={publishedToken}
      onOpenExplore={vi.fn()}
      onOpenWebhook={vi.fn()}
      timestamp={new Intl.DateTimeFormat()}
    />,
  )
const rows = () => [...document.querySelectorAll('section li button')]
const button = (name: string) =>
  [...document.querySelectorAll('button')].find(({ textContent }) =>
    textContent?.includes(name),
  )
const click = (target?: Element) =>
  act(async () => (target as HTMLElement).click())

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  resetCanvasState()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('publishes a sound draft without a word about checks', async () => {
  await render(draft({ llm_id: 'chat@provider' }))
  expect(rows()).toHaveLength(0)
  await click(button('Confirm publish') ?? button('Publish'))
  expect(onPublish).toHaveBeenCalledOnce()
})

it('copies the link to the version that has just gone out', async () => {
  const writeText = vi.fn(async (_text: string) => undefined)
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  await render(draft({ llm_id: 'chat@provider' }), 'public')
  await click(button('Publish'))
  await click(button('Copy'))
  const link = new URL(writeText.mock.calls[0][0])
  expect(link.pathname).toBe('/agent/share')
  expect(Object.fromEntries(link.searchParams)).toMatchObject({
    shared_id: 'canvas',
    auth: 'public',
    release: 'true',
  })
})

it('names each problem, opens its node and still lets it be published', async () => {
  await render(draft({}, '{Retrieval:Gone@formalized_content}'))
  expect(rows().map(({ textContent }) => textContent)).toEqual([
    'WriteNo model selected yet',
    'ReplyRefers to a deleted node: Retrieval',
  ])

  await click(button('Publish anyway'))
  expect(onPublish).toHaveBeenCalledOnce()

  await click(rows()[1])
  expect(hideModal).toHaveBeenCalledOnce()
  expect(useCanvasState.getState().inspected).toEqual({
    nodeId: 'Message:Reply',
    toolId: undefined,
  })
})

it('opens a long list with the focus on the first row that was hidden', async () => {
  const cutOff = Array.from({ length: 7 }, (_, index) => node(`Code:N${index}`))
  await render(draft({ llm_id: 'chat@provider' }, '', cutOff))
  expect(rows()).toHaveLength(3)
  await click(button('Show all 7'))
  expect(rows()).toHaveLength(7)
  expect(document.activeElement).toBe(rows()[3])
})

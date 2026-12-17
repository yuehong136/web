// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import {
  MCPToolRunDialog,
  type ToolRunTarget,
} from '@/pages/settings/mcp/mcp-tool-run-dialog'
import { toolReceipt } from '@/pages/settings/mcp/mcp-tool-confirmation'

const testTool = vi.hoisted(() => vi.fn())
vi.mock('@/api/mcp', () => ({ mcpAPI: { testTool } }))

const close = vi.fn()
const first: ToolRunTarget = {
  serverId: 'server-1',
  serverName: 'Product docs',
  tool: {
    name: 'create_document',
    description: 'Create a document in a team space',
    inputSchema: {
      type: 'object',
      properties: { pin: { type: 'string', writeOnly: true } },
    },
  },
}
let root: Root
let container: HTMLDivElement
const render = async (target: ToolRunTarget | null = first) =>
  act(async () =>
    root.render(<MCPToolRunDialog target={target} onClose={close} />),
  )
const text = () => document.body.textContent ?? ''
const button = (label: string) => {
  const match = Array.from(document.querySelectorAll('button')).find(
    (element) => element.textContent === label,
  )
  if (!match) throw new Error(`Missing action ${label}`)
  return match
}
const click = (label: string) => act(async () => button(label).click())
const field = () => document.querySelector('textarea')!
const fill = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(field(), value)
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  await setProductLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('validates locally and can edit or cancel without contacting the tool', async () => {
  await render()
  await fill('[]')
  await click('Review call')
  expect(document.activeElement).toBe(field())
  expect(field().getAttribute('aria-invalid')).toBe('true')
  const draft = '{"title":"Notes", "notify": true}'
  await fill(draft)
  await click('Review call')
  expect(document.querySelector('textarea')).toBeNull()
  expect(document.activeElement).toBe(button('Edit arguments'))
  expect(text()).toContain('Product docs')
  expect(text()).toContain('create_document')
  expect(text()).toContain('Notes')
  await click('Edit arguments')
  expect(field().value).toBe(draft)
  await click('Review call')
  await click('Cancel')
  expect(close).toHaveBeenCalledOnce()
  expect(testTool).not.toHaveBeenCalled()
})

it('returns focus to the exact tool after a pointer-opened review is canceled', async () => {
  const opener = document.createElement('button')
  document.body.append(opener)
  try {
    await render({ ...first, returnFocus: opener })
    await click('Review call')
    await click('Cancel')
    await render(null)
    await vi.waitFor(() => expect(document.activeElement).toBe(opener))
    expect(testTool).not.toHaveBeenCalled()
  } finally {
    opener.remove()
  }
})

it('allows one reviewed snapshot and never echoes masked fields or their values', async () => {
  const args = {
    title: 'Quarterly notes',
    pin: 'private-pin',
    nested: [
      { api_key: 'private-key', header: 'Bearer private-header' },
      { name: 'authorization', value: 'private-value' },
    ],
    link: 'https://example.test/report?token=private-link',
  }
  testTool.mockResolvedValueOnce({
    isError: false,
    content: [{ text: 'private-pin' }],
  })
  await render()
  await fill('{"title":"draft"}')
  await click('Review call')
  await click('Edit arguments')
  await fill(JSON.stringify(args))
  await click('Review call')
  expect(text()).toContain('Quarterly notes')
  expect(text()).not.toContain('private-')
  expect(text()).toContain('Masked values')
  const allow = button('Allow once')
  await act(async () => {
    allow.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }))
  })
  expect(testTool).not.toHaveBeenCalled()
  await act(async () => {
    allow.click()
    allow.click()
  })
  expect(testTool).toHaveBeenCalledExactlyOnceWith({
    mcp_id: first.serverId,
    tool_name: first.tool.name,
    arguments: args,
    timeout: 30,
  })
  expect(text()).toContain('Tool ran successfully')
  expect(text()).not.toContain('private-')
  await click('Edit arguments')
  expect(field().value).toBe(JSON.stringify(args))
  await click('Review call')
  expect(testTool).toHaveBeenCalledOnce()
})

it('discards an approval on target change and ignores results from a previous session', async () => {
  await render()
  await fill('{"title":"retired"}')
  await click('Review call')
  const second = { ...first, serverId: 'server-2' }
  await render(second)
  expect(field().value).toBe('')
  expect(text()).not.toContain('Allow once')
  const pending = Promise.withResolvers<unknown>()
  testTool.mockReturnValueOnce(pending.promise)
  await click('Review call')
  await click('Allow once')
  expect(text()).toContain('Running tool')
  expect(text()).not.toContain('Allow once')
  expect(testTool).toHaveBeenCalledExactlyOnceWith({
    mcp_id: second.serverId,
    tool_name: second.tool.name,
    arguments: {},
    timeout: 30,
  })
  await render(null)
  await render(second)
  await fill('{"title":"new draft"}')
  await act(async () =>
    pending.resolve({
      isError: false,
      content: [{ text: 'previous receipt' }],
    }),
  )
  expect(field().value).toBe('{"title":"new draft"}')
  expect(text()).not.toContain('previous receipt')
  expect(text()).not.toContain('Tool ran successfully')
})

it('requires fresh approval after a lost response and reports only verified outcomes', async () => {
  testTool.mockRejectedValueOnce(new Error('private-network-detail'))
  testTool.mockResolvedValueOnce({
    isError: true,
    content: [{ text: 'private-response' }],
  })
  await render()
  await fill('{"q":"draft"}')
  await click('Review call')
  await click('Allow once')
  expect(text()).toContain('Execution status unknown')
  expect(text()).not.toContain('private-')
  await click('Edit arguments')
  expect(field().value).toBe('{"q":"draft"}')
  await click('Review call')
  expect(testTool).toHaveBeenCalledOnce()
  await click('Allow once')
  expect(text()).toContain('The tool call failed')
  expect(text()).not.toContain('private-')
  expect(testTool).toHaveBeenCalledTimes(2)
})

it('keeps legacy text distinct from structured success and excludes sensitive output', () => {
  expect(toolReceipt('accepted', false)).toEqual({
    status: 'unconfirmed',
    output: 'accepted',
  })
  expect(toolReceipt('MCP server error: private-detail', false)).toEqual({
    status: 'unconfirmed',
  })
  expect(
    toolReceipt('An error occurred while running the tool.', false),
  ).toEqual({ status: 'unconfirmed' })
  expect(toolReceipt({}, false)).toEqual({ status: 'unconfirmed' })
  const receipt = toolReceipt(
    {
      isError: false,
      content: [{ text: 'Done', password: 'private-password' }],
    },
    false,
  )
  expect(receipt.status).toBe('success')
  expect(receipt.output).toContain('Done')
  expect(receipt.output).not.toContain('private-')
})

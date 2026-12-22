import { webcrypto } from 'node:crypto'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { skillUse } from '@/api/skill-use'
import type { MethodPreview } from '@/api/skill-use-contract'
import type { SkillCamera } from '@/api/creative-recipes'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/types/api'
import { fixedTail } from '../skill-kit-frames'
import { frameMentions, SkillProof } from '../skill-proof'

const name = '岚'
const pin = {
  provider: 'studio' as const,
  skill_id: 'a'.repeat(32),
  space_id: 'b'.repeat(32),
  version_id: 'a'.repeat(32),
  version: '1',
  // Python checksum of the UTF-8 native package, not of its display JSON.
  digest: '63af645d6e83794082ed7b854eb9754a14b78187e4f4a162d5700ba1c83f2df8',
}
const recipe: SkillCamera = {
  tool: 'camera/1',
  points: [
    [0, 100],
    [2200, 102],
    [8000, 114],
    [10000, 116],
  ].map(([at, zoom]) => ({ at, x: 500, y: 500, zoom })),
}
const choice = { name, use: { pin, files: [], implicit: false } }
const item: MethodPreview = {
  pin,
  name,
  host: 'agent',
  description: '',
  automatic: true,
  can_render: true,
  resources: [],
  context: { name, version: pin.version, operation: recipe },
}

let dialog: ReturnType<typeof stubNativeDialog>
let host: HTMLDivElement, root: Root, client: QueryClient
const render = (confirmed = true, message = '') =>
  act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SkillProof
          message={message}
          choice={choice}
          confirmed={confirmed}
          close={vi.fn()}
        />
      </QueryClientProvider>,
    ),
  )
const until = async (fragment: string) =>
  vi.waitFor(
    async () => {
      await act(async () => new Promise<void>((r) => setTimeout(r, 0)))
      expect(document.body.textContent).toContain(fragment)
    },
    { interval: 20, timeout: 2300 },
  )

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('crypto', webcrypto)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  dialog = stubNativeDialog()
  client = new QueryClient()
  useAuthStore.setState({
    user: { id: 'actor', tenant_id: 'tenant' } as UserInfo,
  })
  vi.spyOn(skillUse, 'preview').mockResolvedValue(item)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  dialog.restore()
  client.clear()
  useAuthStore.setState({ user: null })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('computes the exact frame map locally, then withdraws the preview on revocation', async () => {
  await render()
  await until('末段取景参数仍有变化')
  expect(document.body.textContent).not.toContain('creative.')
  expect(document.body.textContent).toContain('已匹配版本回执')
  expect(vi.mocked(skillUse.preview).mock.calls[0][0]).toEqual({
    address: {
      provider: 'studio',
      space_id: pin.space_id,
      skill_id: pin.skill_id,
    },
    expected: pin,
    files: [],
    host: 'agent',
    implicit: false,
  })
  const frames = () =>
    Array.from(
      document.querySelectorAll('.xp-map-row button'),
      (b) => b.textContent,
    )
  expect(frames()).toEqual(['0', '16', '57', '71'])
  const input = document.querySelector<HTMLInputElement>(
    'dialog input[type=number]',
  )!
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!
  await act(async () => {
    set.call(input, '96')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(frames()).toEqual(['0', '21', '76', '95'])
  expect(skillUse.preview).toHaveBeenCalledTimes(1)
  vi.mocked(skillUse.preview).mockRejectedValue(
    new APIError(403, 'DENIED', 'denied'),
  )
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['method-use'] })
  })
  await until('无权访问')
  expect(frames()).toEqual([])
  expect(document.querySelector('pre')).toBeNull()
})

it('withholds mutated operations even if the reported version and digest still match', async () => {
  vi.mocked(skillUse.preview).mockResolvedValueOnce({
    ...item,
    context: {
      name,
      version: '1',
      operation: {
        ...recipe,
        points: recipe.points.map((p) => ({ ...p, x: 499 })),
      },
    },
  })
  await render(false)
  await until('无法校验技能内容')
  expect(document.body.textContent).toContain('无法确认本轮请求')
  expect(document.querySelector('.xp-map')).toBeNull()
  const retry = document.querySelector<HTMLButtonElement>(
    '[role=alert] button',
  )!
  await act(async () => retry.click())
  await until('末段取景参数仍有变化')
  expect(document.querySelector('.xp-map')).not.toBeNull()
})

it('counts a full constant tail, including both edges, without conflating a pan with a hold', () => {
  const last = { at: 71, x: 500, y: 500, zoom: 110 }
  const keys = [
    { ...last, at: 0, zoom: 100 },
    { ...last, at: 57 },
    { ...last, at: 64 },
    last,
  ]
  expect(fixedTail(keys)).toEqual({ first: 57, last: 71, n: 15 })
  expect(fixedTail([...keys.slice(0, -1), { ...last, x: 550 }])).toBeUndefined()
  expect(fixedTail([...keys.slice(0, -1), { ...last, y: 510 }])).toBeUndefined()
  expect(fixedTail([{ ...last, at: 0 }, last])).toEqual({
    first: 0,
    last: 71,
    n: 72,
  })
})

it('uses explicit lengths in the current message without mistaking indices or rates for them', () => {
  expect(
    frameMentions(
      '以第 0 帧开始的 ９６ 帧镜头，测试第 21 帧到第 76 帧，24 帧/秒',
    ),
  ).toEqual([96])
  expect(
    frameMentions('96-frame shot, 48 frames or 72프레임, repeat 48 frames'),
  ).toEqual([96, 48, 72])
  expect(
    frameMentions(
      '第 60 帧，0–40 帧，24 frames per second，23.5 帧，3000 帧或 299 帧',
    ),
  ).toEqual([])
  expect(frameMentions('10 帧、20 帧、30 帧、40 帧、50 帧')).toEqual([
    10, 20, 30, 40,
  ])
})

it('can compare lengths locally and leaves the version and request unchanged', async () => {
  await render(true, '试 96 帧、48 帧和 3 帧')
  await until('消息中提到')
  const input = document.querySelector<HTMLInputElement>(
    'dialog input[type=number]',
  )!
  expect(input.value).toBe('96')
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>('dialog button'),
  ].find((b) => b.textContent?.trim() === '48 帧')!
  await act(async () => button.click())
  expect(input.value).toBe('48')
  expect(button.getAttribute('aria-pressed')).toBe('true')
  const short = [
    ...document.querySelectorAll<HTMLButtonElement>('dialog button'),
  ].find((b) => b.textContent?.trim() === '3 帧')!
  await act(async () => short.click())
  expect(
    document.querySelector('dialog output')?.textContent?.match(/\d+/g),
  ).toEqual(['0', '2'])
  expect(document.querySelector('dialog .sk-graph')).toBeNull()
  expect(skillUse.preview).toHaveBeenCalledTimes(1)
})

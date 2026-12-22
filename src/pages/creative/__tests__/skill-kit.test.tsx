import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { experience, type SkillGuide } from '@/api/creative-experience'
import { cameraFrameMap, mappedFrames } from '@/api/creative-offsets'
import type { SkillCamera, SkillCard } from '@/api/creative-recipes'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { download } from '../download'
import { GuideButton } from '../skill-kit'
import { closestDuration } from '../skill-kit-frames'

vi.mock('../session', () => ({ useSession: () => ({ owner: 'owner' }) }))
vi.mock('../download', () => ({ download: vi.fn() }))

const recipe: SkillCamera = {
  tool: 'camera/1',
  points: [
    { at: 0, x: 550, y: 375, zoom: 103 },
    { at: 5700, x: 630, y: 340, zoom: 132 },
    { at: 8300, x: 620, y: 350, zoom: 155 },
    { at: 10000, x: 620, y: 350, zoom: 155 },
  ],
  hold: { edge: 'end', frames: 8 },
}
const card: SkillCard = {
  id: 'motion',
  series_id: 'series',
  binding: null,
  mine: true,
  visibility: 'private',
  number: 2,
  created_at: '2026-12-22T00:00:00Z',
  package: { schema_version: 'cairvo-skill/1', title: '星仪', recipe },
}
const kit: SkillGuide = {
  name: 'cairvo-camera-' + 'a'.repeat(16),
  number: 2,
  edition_id: 'motion',
  sha256: 'b'.repeat(64),
  bytes: 1234,
  digest: 'c'.repeat(64),
  host_policy: 'policy:\n  allow_implicit_invocation: false\n',
  reference: JSON.stringify(card.package),
  instructions: '<img src=x>',
  frame_map: cameraFrameMap(recipe),
}
let host: HTMLDivElement,
  root: Root,
  cache: QueryClient,
  dialog: ReturnType<typeof stubNativeDialog>
const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (v) => v.textContent?.trim() === label,
  )
const click = async (text: string) => {
  const b = button(text)
  expect(b?.disabled, text).toBe(false)
  await act(async () => b!.click())
}
const settle = async (probe: () => boolean) =>
  vi.waitFor(
    async () => {
      await act(async () => new Promise<void>((r) => setTimeout(r, 0)))
      expect(probe()).toBe(true)
    },
    { interval: 10, timeout: 2200 },
  )

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  dialog = stubNativeDialog()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  cache = new QueryClient()
  vi.spyOn(experience, 'guide').mockResolvedValue(kit)
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <GuideButton card={card} initial={72} disabled={false} />
      </QueryClientProvider>,
    ),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  cache.clear()
  dialog.restore()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.mocked(download).mockReset()
})

it('rebinds a fixed end hold, rejects collisions and preserves the chosen trial across file tabs', async () => {
  const before = structuredClone(card)
  expect(mappedFrames(recipe, 48)).toEqual([0, 27, 40, 47])
  expect(mappedFrames(recipe, 72)).toEqual([0, 44, 64, 71])
  expect(mappedFrames(recipe, 96)).toEqual([0, 60, 88, 95])
  expect(mappedFrames(recipe, 9)).toBeNull()
  expect(closestDuration(recipe, 9)).toBe(10)
  await click('导出技能包')
  await settle(() => !!button('64'))
  const input = document.querySelector<HTMLInputElement>(
    'dialog input[type=number]',
  )!
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!
  await act(async () => {
    set.call(input, '9')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(document.querySelector('dialog')?.textContent).toContain('重叠')
  await click('试用 10 帧')
  expect(input.value).toBe('10')
  await click('1')
  await click('说明')
  expect(document.querySelector('dialog textarea')?.textContent).toBe(
    '<img src=x>',
  )
  expect(document.querySelector('dialog img')).toBeNull()
  await click('帧表')
  expect(button('1')?.getAttribute('aria-pressed')).toBe('true')
  expect(card).toEqual(before)
  expect(download).not.toHaveBeenCalled()
})

it('hides a revoked preview including during retry and cancels an unfinished save on close', async () => {
  const transfer = Promise.withResolvers<Blob>()
  const retry = Promise.withResolvers<SkillGuide>()
  const send = vi
    .spyOn(experience, 'download')
    .mockRejectedValueOnce(new APIError(409, 'STALE', 'skill_changed'))
    .mockImplementationOnce(() => transfer.promise)
  await click('导出技能包')
  await settle(() => !!button('64'))
  await click('下载 ZIP')
  await settle(() => !!button('重试'))
  expect(button('下载 ZIP')?.disabled).toBe(true)
  expect(document.querySelector('dialog textarea')).toBeNull()
  vi.mocked(experience.guide).mockImplementationOnce(() => retry.promise)
  await click('重试')
  expect(button('64')).toBeUndefined()
  await act(async () => retry.resolve(kit))
  await settle(() => !!button('64'))
  await click('下载 ZIP')
  await settle(() => send.mock.calls.length === 2)
  const signal = send.mock.calls[1][3]
  expect(signal?.aborted).toBe(false)
  await click('关闭')
  expect(signal?.aborted).toBe(true)
  await act(async () => transfer.resolve(new Blob(['late'])))
  expect(download).not.toHaveBeenCalled()
})

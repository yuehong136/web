import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { VideoJob } from '@/api/videos'
import { ModalTrigger } from '@/components/ui/modal-primitives'
import { VideoViewer } from '../video-viewer'

const { still, content } = vi.hoisted(() => ({
  still: vi.fn(() => false),
  content: vi.fn(),
}))
vi.mock('@/themes/use-reduced-motion', () => ({
  useReducedMotionPreference: still,
}))
vi.mock('@/hooks/use-video-request', () => ({ useVideoContent: content }))

const job = {
  id: '1'.repeat(32),
  model: 'kling-4.0',
  prompt: 'a lake at dawn',
} as VideoJob

let root: Root, host: HTMLDivElement
const reuse = vi.fn()
const film = () => document.querySelector('video')!
async function open() {
  await act(async () =>
    root.render(
      <VideoViewer job={job} ratio={0.75} poster="blob:frame" onReuse={reuse}>
        <ModalTrigger>open</ModalTrigger>
      </VideoViewer>,
    ),
  )
  expect(content).not.toHaveBeenCalled()
  await act(async () => host.querySelector('button')!.click())
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  content.mockReturnValue({ url: 'blob:film', error: false, retry: vi.fn() })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
  still.mockReturnValue(false)
  vi.unstubAllGlobals()
})

it('loads the film on opening and plays it muted, with controls', async () => {
  await open()
  expect(content).toHaveBeenCalledWith(job, true)
  expect(film().autoplay).toBe(true)
  expect(film().muted).toBe(true)
  expect(film().controls).toBe(true)
  expect(film().getAttribute('poster')).toBe('blob:frame')
  expect(film().style.getPropertyValue('--ratio')).toBe('0.75')
})

it('waits for the play button when motion is reduced', async () => {
  still.mockReturnValue(true)
  await open()
  expect(film().autoplay).toBe(false)
})

it('closes and hands over the settings', async () => {
  await open()
  const button = [...document.querySelectorAll('[role=dialog] button')].find(
    (node) => node.textContent === '复用设置',
  ) as HTMLButtonElement
  await act(async () => button.click())
  expect(reuse).toHaveBeenCalledOnce()
})

import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AvatarUpload as MemoryAvatar } from '@/components/memory/AvatarUpload'
import { toast } from '@/lib/toast'
import { changeLanguage } from '@/locales/i18n'
import { AvatarUpload } from '../avatar-upload'
import { createReactHarness } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
vi.mock('@/lib/toast', () => ({ toast: { error: vi.fn() } }))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await changeLanguage('en-US')
})

afterEach(async () => {
  await cleanup()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function pick(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

for (const [label, Upload] of [
  ['profile', AvatarUpload],
  ['memory', MemoryAvatar],
] as const) {
  test(
    label +
      ' rejects an oversized file before reading and allows immediate reselection',
    async () => {
      const changed = vi.fn()
      const read = vi
        .spyOn(FileReader.prototype, 'readAsDataURL')
        .mockImplementation(() => {})
      await render(<Upload value="saved.png" onChange={changed} />)
      const input =
        document.querySelector<HTMLInputElement>('input[type="file"]')!
      const reset = vi.spyOn(input, 'value', 'set')
      const oversized = new File([new Uint8Array(4194305)], 'avatar.png', {
        type: 'image/png',
      })
      await pick(input, oversized)
      await pick(input, oversized)
      expect(toast.error).toHaveBeenCalledTimes(2)
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('4 MB'))
      expect(reset.mock.calls).toEqual([[''], ['']])
      expect(read).not.toHaveBeenCalled()
      expect(changed).not.toHaveBeenCalled()
      expect(document.querySelector('[role="dialog"]')).toBeNull()

      for (const length of [4194303, 4194304]) {
        const image = new File([new Uint8Array(length)], 'avatar.png', {
          type: 'image/png',
        })
        await pick(input, image)
        expect(read).toHaveBeenLastCalledWith(image)
      }
      expect(read).toHaveBeenCalledTimes(2)
      expect(reset).toHaveBeenCalledTimes(4)
      expect(toast.error).toHaveBeenCalledTimes(2)
    },
  )
}

test('memory avatar resets the input on an invalid file type', async () => {
  const changed = vi.fn()
  const read = vi.spyOn(FileReader.prototype, 'readAsDataURL')
  await render(<MemoryAvatar onChange={changed} />)
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  const reset = vi.spyOn(input, 'value', 'set')
  await pick(input, new File(['x'], 'image.txt', { type: 'text/plain' }))
  expect(read).not.toHaveBeenCalled()
  expect(changed).not.toHaveBeenCalled()
  expect(reset).toHaveBeenCalledWith('')
  expect(toast.error).toHaveBeenCalledTimes(1)
})

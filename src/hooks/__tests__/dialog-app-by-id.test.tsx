import { act, useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dialogAPI } from '@/api/dialog'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import type { DialogApp } from '@/types/api'
import { useDialogAppById } from '../use-dialog-apps'

const { render, cleanup } = createReactHarness()
const app = { id: 'app', name: 'App' } as DialogApp
const read = vi.spyOn(dialogAPI, 'getDetail')
let found: ReturnType<typeof useDialogAppById>

function Reader() {
  const value = useDialogAppById('app')
  useEffect(() => {
    found = value
  })
  return null
}
const settled = (change?: () => unknown) =>
  act(async () => {
    await change?.()
    await new Promise((done) => setTimeout(done, 20))
  })

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(dialogAPI, 'list').mockResolvedValue({ dialogs: [], total: 0 })
  read.mockReset()
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})
const show = async () => {
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <Reader />
    </QueryClientProvider>,
  )
  await settled()
}

it('keeps an app that was read when reading it again fails', async () => {
  read.mockResolvedValueOnce(app).mockRejectedValue(new Error('offline'))
  await show()
  expect(found).toMatchObject({ app, error: null })
  // A conversation with it is on screen and must not give way to an error.
  await settled(() => found.refetch())
  expect(read).toHaveBeenCalledTimes(2)
  expect(found).toMatchObject({ app, error: null })
})

it('says at once that an app cannot be read', async () => {
  read.mockRejectedValue(new Error('offline'))
  await show()
  expect(read).toHaveBeenCalledOnce()
  expect(found.app).toBeUndefined()
  expect(found.error?.message).toBe('offline')
})

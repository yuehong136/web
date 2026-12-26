import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { AppToaster } from '../app-toaster'
import { Dialog, DialogContent, DialogTitle } from '../dialog'
import { createReactHarness } from './helpers/react-harness'
import { stubNativeDialog } from './native-dialog'

const { render, cleanup } = createReactHarness()
let nativeDialog: ReturnType<typeof stubNativeDialog>

beforeEach(() => {
  nativeDialog = stubNativeDialog()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }))
})
afterEach(async () => {
  toast.dismiss()
  await cleanup()
  vi.unstubAllGlobals()
  nativeDialog.restore()
})

const message = () =>
  document.querySelector<HTMLElement>('[data-sonner-toast][data-type="error"]')
const show = (text: string) =>
  act(async () => {
    toast.error(text)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

it('paints toasts with theme tokens and a semantic icon', async () => {
  await render(<AppToaster />)
  await show('Upload failed')

  const toaster = document.querySelector<HTMLElement>('[data-sonner-toaster]')
  expect(toaster?.style.getPropertyValue('--normal-bg')).toBe(
    'var(--color-overlay)',
  )
  // Sonner's own palette only applies to rich colours.
  expect(message()?.dataset.richColors).not.toBe('true')
  expect(message()?.querySelector('[data-icon] .text-danger-fg')).not.toBeNull()
  expect(message()?.textContent).toContain('Upload failed')
})

it.each([{ modal: false }, { modal: true }])(
  'moves into an open dialog and back to the page (modal: $modal)',
  async ({ modal }) => {
    const app = (open: boolean) => (
      <>
        <AppToaster />
        <Dialog open={open} onOpenChange={() => undefined}>
          <DialogContent modal={modal}>
            <DialogTitle>Rename</DialogTitle>
          </DialogContent>
        </Dialog>
      </>
    )
    await render(app(false))
    await show('Rename failed')
    const shown = message()
    expect(shown?.closest('dialog')).toBeNull()

    await render(app(true))
    expect(shown?.closest('dialog')).not.toBeNull()
    expect(message()).toBe(shown)

    await render(app(false))
    expect(shown?.isConnected).toBe(true)
    expect(shown?.closest('dialog')).toBeNull()
  },
)

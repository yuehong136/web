import { act, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '../dialog'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '../action-menu'
import { AlertDialog, AlertDialogContent } from '../alert-dialog'
import { Collapsible, CollapsibleContent } from '../collapsible'
import { ConfirmDialog } from '../confirm-dialog'
import { ModalContent, ModalRoot, ModalTitle } from '../modal-primitives'
import { stubExitAnimations } from './helpers/exit-animations'
import { byRole, createReactHarness, press } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
let animations: ReturnType<typeof stubExitAnimations> | undefined

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})
afterEach(async () => {
  await cleanup()
  animations?.restore()
  animations = undefined
})

const button = (text: string) =>
  [...document.querySelectorAll('button')].find(
    (node) => node.textContent === text,
  )!
const click = (text: string) =>
  act(async () => {
    button(text).focus()
    button(text).click()
  })
/** Focus returns in the frame after closing. */
const nextFrame = () =>
  act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
  })

function Editor({
  children,
  nested,
  mounted = false,
}: {
  children?: ReactNode
  nested?: ReactNode
  /** The owner unmounts the dialog instead of closing it. */
  mounted?: boolean
}) {
  const [name, setName] = useState<string | null>(null)
  const dialog = (
    <Dialog
      open={name !== null}
      onOpenChange={(open) => !open && setName(null)}
    >
      <DialogContent>
        <DialogTitle>Rename {name}</DialogTitle>
        {children ?? <input aria-label="Name" />}
        <DialogFooter>
          <button type="button" onClick={() => setName(null)}>
            Cancel
          </button>
          <button type="button">Save</button>
        </DialogFooter>
        {nested}
      </DialogContent>
    </Dialog>
  )
  return (
    <>
      <button type="button" onClick={() => setName('Q3 contracts')}>
        Rename
      </button>
      {mounted ? name !== null && dialog : dialog}
    </>
  )
}

it.each([{ mounted: false }, { mounted: true }])(
  'moves focus into the content and back to the opener (%o)',
  async (props) => {
    await render(<Editor {...props} />)
    await click('Rename')
    // The close button comes first in the document but is not where work starts.
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Name')

    await click('Cancel')
    expect(document.querySelector('dialog')).toBeNull()
    await nextFrame()
    expect(document.activeElement).toBe(button('Rename'))
  },
)

it('leaves focus where a field asked for it, and returns past that field', async () => {
  await render(
    <Editor>
      <input aria-label="First" />
      {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the case under test */}
      <input aria-label="Second" autoFocus />
    </Editor>,
  )
  await click('Rename')
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Second')
  await press('Escape')
  await nextFrame()
  expect(document.activeElement).toBe(button('Rename'))
})

it('focuses the panel when it holds nothing to operate', async () => {
  await render(
    <Dialog open onOpenChange={() => {}}>
      <DialogContent showCloseButton={false}>
        <DialogTitle>Generating</DialogTitle>
      </DialogContent>
    </Dialog>,
  )
  expect(document.activeElement?.getAttribute('data-slot')).toBe('dialog-panel')
})

it('sends Tab back into the panel at both ends', async () => {
  await render(<Editor />)
  await click('Rename')
  const [start, end] = document.querySelectorAll<HTMLElement>(
    'dialog > [tabindex="0"]',
  )
  await act(async () => end.focus())
  expect(document.activeElement?.getAttribute('data-slot')).toBe('dialog-close')
  await act(async () => start.focus())
  expect(document.activeElement).toBe(button('Save'))
})

it('returns to the menu button when the menu item that opened it is gone', async () => {
  function FromMenu() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <ActionMenu>
          <ActionMenuTrigger>More</ActionMenuTrigger>
          <ActionMenuContent>
            <ActionMenuItem onClick={() => setOpen(true)}>
              Rename
            </ActionMenuItem>
          </ActionMenuContent>
        </ActionMenu>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogTitle>Rename</DialogTitle>
            <input aria-label="Name" />
          </DialogContent>
        </Dialog>
      </>
    )
  }
  await render(<FromMenu />)
  await click('More')
  await act(async () => {
    byRole('menuitem')[0].focus()
    byRole('menuitem')[0].click()
  })
  await vi.waitFor(() => expect(byRole('menu')).toHaveLength(0))
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Name')
  await press('Escape')
  await nextFrame()
  expect(document.activeElement).toBe(button('More'))
})

it('lets a nested confirmation own focus and Escape', async () => {
  function Nested() {
    const [asking, setAsking] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setAsking(true)}>
          Discard
        </button>
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title="Discard changes?"
          confirmLabel="Yes"
          cancelLabel="Keep editing"
          onConfirm={() => undefined}
        />
      </>
    )
  }
  await render(<Editor nested={<Nested />} />)
  await click('Rename')
  await click('Discard')
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(button('Keep editing')),
  )
  await press('Escape')
  await vi.waitFor(() => expect(byRole('alertdialog')).toHaveLength(0))
  expect(document.querySelector('dialog')?.open).toBe(true)
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Discard')))
})

it('lets the page scroll again when a confirmation closes the dialog with it', async () => {
  const layers = (open: boolean) => (
    <Dialog open={open} onOpenChange={() => undefined}>
      <DialogContent>
        <DialogTitle>Rename</DialogTitle>
        <ConfirmDialog
          open={open}
          onOpenChange={() => undefined}
          title="Discard changes?"
          onConfirm={() => undefined}
        />
      </DialogContent>
    </Dialog>
  )
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  await render(layers(true))
  await settle()
  expect(getComputedStyle(document.body).overflowY).toBe('hidden')
  await render(layers(false))
  await settle()
  expect(document.body.classList).not.toContain('overflow-hidden')
  expect(document.body.style.overflowY).toBe('')
})

it('leaves no inline scroll style from the older alert to outrank the lock', async () => {
  const alert = (open: boolean) => (
    <AlertDialog open={open} onOpenChange={() => undefined}>
      <AlertDialogContent>Disconnect?</AlertDialogContent>
    </AlertDialog>
  )
  await render(alert(true))
  expect(document.body.style.overflow).toBe('hidden')
  await render(alert(false))
  expect(document.body.style.overflow).toBe('')
})

it('leaves with its sections still open and off the page’s radio groups', async () => {
  animations = stubExitAnimations()
  const page = (open: boolean) => (
    <>
      <input type="radio" name="scope" aria-label="Mine" defaultChecked />
      {open && (
        <ModalRoot open>
          <ModalContent>
            <ModalTitle>Share</ModalTitle>
            <Collapsible defaultOpen>
              <CollapsibleContent>
                <form>
                  <input type="radio" name="scope" defaultChecked />
                </form>
              </CollapsibleContent>
            </Collapsible>
          </ModalContent>
        </ModalRoot>
      )}
    </>
  )
  await render(page(true))
  await render(page(false))
  const picture = document.querySelector('[role="dialog"]')!
  expect(picture.closest<HTMLElement>('[data-base-ui-portal]')?.inert).toBe(
    true,
  )
  expect(picture.hasAttribute('data-ending-style')).toBe(true)
  const section = picture.querySelector('[data-slot="collapsible-content"]')!
  expect(section.hasAttribute('data-ending-style')).toBe(false)
  expect(section.querySelector('input')?.name).toBe('')
  expect(document.querySelector<HTMLInputElement>('input')?.checked).toBe(true)
})

it.each([{ mounted: false }, { mounted: true }])(
  'leaves as an inert picture of what it showed (%o)',
  async (props) => {
    animations = stubExitAnimations()
    await render(<Editor {...props} />)
    await click('Rename')
    const field = document.querySelector('input')!
    field.value = 'Q4 contracts'
    await click('Cancel')

    const picture = document.querySelector('dialog')!
    expect(picture.open).toBe(false)
    expect(picture.inert).toBe(true)
    expect(picture.getAttribute('aria-hidden')).toBe('true')
    // The owner has already cleared the name, and nothing can be found by id.
    expect(picture.querySelector('h2')?.textContent).toBe('Rename Q3 contracts')
    expect(picture.querySelector('input')?.value).toBe('Q4 contracts')
    expect(picture.querySelector('[id]')).toBeNull()
    expect(
      picture.querySelector('[data-slot="dialog-panel"][data-ending-style]'),
    ).not.toBeNull()
    // The page is back at once: it scrolls and has focus while this plays.
    expect(document.body.classList).not.toContain('overflow-hidden')
    await nextFrame()
    expect(document.activeElement).toBe(button('Rename'))

    await animations.finish()
    expect(document.querySelector('dialog')).toBeNull()
  },
)

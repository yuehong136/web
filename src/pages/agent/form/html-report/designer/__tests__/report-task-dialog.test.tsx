import { act, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Textarea } from '@/components/ui/textarea'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { ReportPreviewDialog, ReportTaskDialog } from '../report-task-dialog'

let root: Root
let host: HTMLDivElement

function Editor({ onDismiss }: { onDismiss: () => void }) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(false)
  return (
    <Sheet open onOpenChange={onDismiss}>
      <SheetContent>
        <SheetTitle>Editor</SheetTitle>
        <button type="button" onClick={() => setOpen(true)}>
          Run
        </button>
        {open && (
          <ReportTaskDialog
            title="Test run"
            description="Supply an example"
            sourceRef={input}
            busy={busy}
            onClose={() => setOpen(false)}
          >
            <Textarea ref={input} disabled={busy} />
            <button type="button" onClick={() => setBusy(!busy)}>
              {busy ? 'Cancel' : 'Start'}
            </button>
            <button type="button" onClick={() => setPreview(true)}>
              Preview
            </button>
            {preview && (
              <ReportPreviewDialog
                title="Result"
                onClose={() => setPreview(false)}
              >
                <button type="button">Back</button>
              </ReportPreviewDialog>
            )}
          </ReportTaskDialog>
        )}
      </SheetContent>
    </Sheet>
  )
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

const button = (text: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (node) => node.textContent === text,
  )!
const escape = () =>
  act(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      }),
    )
  })
const click = (target: HTMLButtonElement) =>
  act(async () => {
    target.focus()
    target.click()
  })
const focused = (element: Element | null) =>
  vi.waitFor(() => expect(document.activeElement).toBe(element))

it('locks a running task and unwinds preview, input and editor one Escape at a time', async () => {
  const onDismiss = vi.fn()
  await act(async () => root.render(<Editor onDismiss={onDismiss} />))
  const run = button('Run')
  await click(run)
  const input = document.querySelector('textarea')!
  await focused(input)
  input.value = 'Working draft'
  await click(button('Start'))
  await escape()
  expect(input.disabled).toBe(true)
  expect(input.isConnected).toBe(true)
  expect(onDismiss).not.toHaveBeenCalled()
  await click(button('Cancel'))
  const preview = button('Preview')
  await click(preview)
  await focused(button('Back'))
  await escape()
  await focused(preview)
  expect(document.querySelector('textarea')).toBe(input)
  expect(input.value).toBe('Working draft')
  expect(onDismiss).not.toHaveBeenCalled()
  await escape()
  await focused(run)
  expect(onDismiss).not.toHaveBeenCalled()
  await escape()
  expect(onDismiss).toHaveBeenCalledTimes(1)
})

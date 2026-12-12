import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { UploadFile } from '@/config/chat'
import { PromptInput, PromptInputTextarea } from '../chat/prompt-input'
import {
  PromptInputAttachments,
  type PromptInputAttachmentsProps,
} from '../chat/prompt-input-attachments'
import { byLabel, click, mount } from './collection-test-utils'

const failed: UploadFile = { uid: 'first', name: 'report.pdf', status: 'error' }
const ready: UploadFile = { uid: 'second', name: 'notes.txt', status: 'done' }
const uploading: UploadFile = {
  uid: 'third',
  name: 'report.pdf',
  status: 'uploading',
  percent: 39.7,
}

const labels = {
  title: 'Attachments',
  close: 'Close attachments',
  pick: 'Choose files',
  release: 'Drop to upload',
  limits: 'Up to three files',
  retry: (name: string) => `Retry ${name}`,
  remove: (name: string) => `Remove ${name}`,
}

const onSubmit = vi.fn()
const onRemove = vi.fn()
const onRetry = vi.fn()
const onUpload = vi.fn()
const onClose = vi.fn()
let view: ReturnType<typeof mount>
beforeEach(() => {
  vi.clearAllMocks()
  view = mount()
})
afterEach(() => view.unmount())

const render = (
  files: UploadFile[],
  props?: Partial<PromptInputAttachmentsProps>,
) =>
  view.render(
    <PromptInput onSubmit={onSubmit}>
      <PromptInputAttachments
        files={files}
        describe={(file) =>
          file.status === 'uploading'
            ? `Uploading ${Math.round(file.percent ?? 0)}%`
            : file.status === 'error'
              ? 'Upload failed'
              : '2 KB'
        }
        labels={labels}
        maxCount={3}
        onUpload={onUpload}
        onRemove={onRemove}
        onRetry={onRetry}
        onClose={onClose}
        {...props}
      />
      <PromptInputTextarea value="Keep my draft" onChange={() => undefined} />
      <button type="submit">Send</button>
    </PromptInput>,
  )
const rows = () =>
  Array.from(
    view.container.querySelectorAll<HTMLLIElement>('ul > li[data-status]'),
  )
const label = (name: string) => byLabel(view.container, name)!
const emptyButton = () =>
  view.container.querySelector<HTMLButtonElement>('section > button')!

it('exposes each file, its actual state and named upload progress even for duplicate names', async () => {
  await render([failed, ready, uploading])
  const items = rows()
  expect(
    items.map(
      (item) =>
        item.querySelector<HTMLElement>('[data-slot=attachment]')!.dataset
          .state,
    ),
  ).toEqual(['error', 'done', 'uploading'])
  expect(
    items.map(
      (item) =>
        document.getElementById(item.getAttribute('aria-describedby')!)!
          .textContent,
    ),
  ).toEqual(['Upload failed', '2 KB', 'Uploading 40%'])
  const progress = items[2].querySelector('progress')!
  expect(progress.value).toBe(40)
  expect(progress.max).toBe(100)
  expect(progress.getAttribute('aria-valuetext')).toBe('Uploading 40%')
  expect(
    document.getElementById(progress.getAttribute('aria-labelledby')!),
  ).toBe(items[2].querySelector('[data-slot=attachment-title]'))
  expect(byLabel(view.container, labels.pick)).toBeNull()
  await click(byLabel(items[2], labels.remove(uploading.name))!)
  expect(onRemove).toHaveBeenCalledWith(uploading.uid)
  expect(onRetry).not.toHaveBeenCalled()
  await render([ready, { ...uploading, status: 'done' }])
  expect(view.container.querySelector('progress')).toBeNull()
  expect(label(labels.pick)).toBeTruthy()
})

it('offers one retry button that includes the failed file text and icon, without submitting the form', async () => {
  await render([failed, ready])
  const row = rows()[0]
  const retry = label(labels.retry(failed.name))
  expect(row.querySelectorAll('button')).toHaveLength(2)
  expect(row.querySelector('button button')).toBeNull()
  expect(retry.tabIndex).toBe(0)
  expect(retry.getAttribute('aria-describedby')).toBe(
    row.getAttribute('aria-describedby'),
  )
  await click(retry.querySelector('[data-slot=attachment-title]')!)
  expect(onRetry).toHaveBeenCalledExactlyOnceWith(failed.uid)
  expect(retry.querySelector('svg')).toBeTruthy()
  await click(retry)
  expect(onRetry).toHaveBeenCalledTimes(2)
  expect(onRemove).not.toHaveBeenCalled()
  await click(label(labels.remove(failed.name)))
  await click(label(labels.close))
  expect(onRemove).toHaveBeenCalledExactlyOnceWith(failed.uid)
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onSubmit).not.toHaveBeenCalled()
  await click(view.container.querySelector('button[type=submit]')!)
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

it('keeps focus on the replacement action, then its neighbour and finally the original draft', async () => {
  await render([failed, ready])
  const draft = view.container.querySelector('textarea')!
  draft.setSelectionRange(3, 5)
  const retry = label(labels.retry(failed.name))
  retry.focus()
  await click(retry)
  await render([ready, uploading])
  const remove = label(labels.remove(uploading.name))
  expect(document.activeElement).toBe(remove)
  const repeat = new KeyboardEvent('keydown', {
    key: 'Enter',
    repeat: true,
    bubbles: true,
    cancelable: true,
  })
  remove.dispatchEvent(repeat)
  expect(repeat.defaultPrevented).toBe(true)
  await click(remove)
  await render([ready])
  const last = label(labels.remove(ready.name))
  expect(document.activeElement).toBe(last)
  await click(last)
  await render([])
  expect(document.activeElement).toBe(draft)
  expect(draft.value).toBe('Keep my draft')
  expect([draft.selectionStart, draft.selectionEnd]).toEqual([3, 5])
  expect(onSubmit).not.toHaveBeenCalled()
})

it('does not claim focus after the user has moved or expose retry when unavailable', async () => {
  await render([failed, ready], { onRetry: undefined })
  expect(byLabel(view.container, labels.retry(failed.name))).toBeNull()
  expect(rows()[0].textContent).toContain('Upload failed')
  const remove = label(labels.remove(failed.name))
  remove.focus()
  await click(remove)
  const close = label(labels.close)
  close.focus()
  await render([ready])
  expect(document.activeElement).toBe(close)
})

it('opens the same picker from the empty tray and the add button, respecting remaining capacity', async () => {
  await render([], { dragging: true })
  expect(emptyButton().textContent).toContain(labels.release)
  const input =
    view.container.querySelector<HTMLInputElement>('input[type=file]')!
  const open = vi.spyOn(input, 'click')
  await click(emptyButton())
  await render([ready, failed])
  await click(label(labels.pick))
  expect(open).toHaveBeenCalledTimes(2)
  const file = new File(['notes'], 'notes.txt')
  Object.defineProperty(input, 'files', {
    value: [file, new File(['extra'], 'extra.txt')],
  })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(onUpload).toHaveBeenCalledExactlyOnceWith(file)
  expect(onSubmit).not.toHaveBeenCalled()
})

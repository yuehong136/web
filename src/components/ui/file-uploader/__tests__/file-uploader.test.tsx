import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { createReactHarness } from '../../__tests__/helpers/react-harness'
import { FileUploader } from '../index'
import type { FileUploaderProps, UploadFile } from '../types'

const { render, cleanup } = createReactHarness()

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  await changeLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  await changeLanguage('zh-CN')
})

const onChange = vi.fn()
const onRejected = vi.fn()
function Uploader({
  maxFileCount = 5,
  accept,
}: Pick<FileUploaderProps, 'maxFileCount' | 'accept'>) {
  const [files, setFiles] = useState<UploadFile[]>([])
  return (
    <FileUploader
      value={files}
      onValueChange={(next) => {
        onChange(next)
        setFiles(next)
      }}
      onFilesRejected={onRejected}
      maxFileCount={maxFileCount}
      accept={accept}
      enableFolderUpload={false}
    />
  )
}

const zone = () =>
  document.querySelector<HTMLElement>('[data-slot="dropzone"]')!
const views = () => [...zone().querySelectorAll<HTMLElement>(':scope > div')]
/** Which of the two views is out of reach: the open area, the add-more row. */
const folded = () => views().map((view) => view.hasAttribute('inert'))
const files = (...names: string[]) =>
  names.map((name) => new File([name], name, { type: 'application/pdf' }))
/** react-dropzone reads files and items from the event, both asynchronously. */
const drag = (type: string, dropped: File[]) =>
  act(async () => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, {
      dataTransfer: {
        types: ['Files'],
        files: dropped,
        items: dropped.map((file) => ({
          kind: 'file',
          type: file.type,
          getAsFile: () => file,
        })),
      },
    })
    zone().dispatchEvent(event)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

it('says how many files are about to be dropped', async () => {
  await render(<Uploader />)
  expect(zone().dataset.state).toBe('idle')
  await drag('dragenter', files('a.pdf', 'b.pdf', 'c.pdf'))
  expect(zone().dataset.state).toBe('over')
  expect(zone().textContent).toContain('Drop to add 3 files')
  await drag('dragleave', [])
  expect(zone().dataset.state).toBe('idle')
})

it('promises what a drop would keep, and refuses only when that is nothing', async () => {
  await render(<Uploader maxFileCount={2} />)
  await drag('dragenter', files('a.pdf', 'b.pdf', 'c.pdf'))
  expect(zone().dataset.state).toBe('over')
  expect(zone().textContent).toContain('Drop to add 2 files')
  await drag('dragleave', [])

  await render(<Uploader accept={{ 'image/png': [] }} />)
  await drag('dragenter', files('a.pdf'))
  expect(zone().dataset.state).toBe('rejected')
  expect(zone().textContent).toContain('These files can’t be added here')
})

it('folds into an add-more row once there is a list, and opens for a drag', async () => {
  await render(<Uploader />)
  const [area, row] = views()
  expect(folded()).toEqual([false, true])

  const choose = area.querySelector('button')!
  choose.focus()
  await drag('drop', files('a.pdf', 'b.pdf'))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(document.body.textContent).toContain('a.pdf')
  expect(folded()).toEqual([true, false])
  // The button that had focus is folded away with its area.
  expect(document.activeElement).toBe(row.querySelector('button'))

  await drag('dragenter', files('c.pdf'))
  expect(folded()).toEqual([false, true])
  await drag('drop', files('c.pdf'))
  expect(folded()).toEqual([true, false])
  expect(document.body.textContent).toContain('c.pdf')
})

it('names the file its buttons act on and unfolds after the last one', async () => {
  await render(<Uploader />)
  await drag('drop', files('a.pdf'))
  const remove = document.querySelector<HTMLElement>(
    'button[aria-label="Remove file a.pdf"]',
  )!
  await act(async () => remove.click())
  expect(onChange).toHaveBeenLastCalledWith([])
  expect(folded()).toEqual([false, true])
})

it('still reports files over the limit instead of dropping them silently', async () => {
  await render(<Uploader maxFileCount={1} />)
  await drag('drop', files('a.pdf', 'b.pdf'))
  expect(onRejected).toHaveBeenCalled()
})

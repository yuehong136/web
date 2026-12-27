// @vitest-environment jsdom
import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import type { UploadFile } from '@/components/ui/file-uploader'
import { setProductLanguage } from '@/locales/i18n'
import { CreateFiles } from '../create-files'

vi.mock('../../uploads/load', () => ({
  UploadDock: { preload: vi.fn(async () => undefined) },
}))
const view = createReactHarness()
let files: UploadFile[] = []

function Page({ disabled = false }: { disabled?: boolean }) {
  const [staged, setStaged] = useState<UploadFile[]>([])
  return (
    <>
      <CreateFiles
        files={staged}
        onChange={(next) => {
          files = next
          setStaged(next)
        }}
        disabled={disabled}
      />
      <textarea />
    </>
  )
}

const drop = (selector: string, ...names: string[]) =>
  act(async () => {
    const dropped = names.map((name) => new File(['text'], name))
    const event = Object.assign(
      new Event('drop', { bubbles: true, cancelable: true }),
      {
        dataTransfer: {
          types: ['Files'],
          items: dropped.map((file) => ({
            kind: 'file',
            type: '',
            getAsFile: () => file,
          })),
          files: dropped,
        },
      },
    )
    document.querySelector(selector)!.dispatchEvent(event)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const names = () => files.map((file) => file.name)

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  files = []
  await setProductLanguage('en-US')
})
afterEach(() => view.cleanup())

it('takes files dropped on the area or anywhere else, each of them once', async () => {
  await view.render(<Page />)
  await drop('[data-slot="dropzone"]', 'a.pdf')
  expect(names()).toEqual(['a.pdf'])
  expect(document.querySelector('[role="alert"]')).toBeNull()
  await drop('textarea', 'b.md')
  expect(names()).toEqual(['a.pdf', 'b.md'])
  expect(document.querySelector('[role="alert"]')).toBeNull()
})

it.each(['textarea', '[data-slot="dropzone"]'])(
  'keeps a folder that is still being read when more is dropped on %s',
  async (selector) => {
    await view.render(<Page />)
    const read = Promise.withResolvers<void>()
    const entry = {
      name: 'slow.pdf',
      fullPath: '/docs/slow.pdf',
      isFile: true,
      isDirectory: false,
      file: (done: (file: File) => void) =>
        void read.promise.then(() => done(new File(['text'], 'slow.pdf'))),
    }
    const folder = {
      name: 'docs',
      fullPath: '/docs',
      isFile: false,
      isDirectory: true,
      createReader: () => {
        const batches = [[entry], []]
        return {
          readEntries: (done: (e: unknown) => void) => done(batches.shift()),
        }
      },
    }
    await act(async () => {
      document.querySelector(selector)!.dispatchEvent(
        Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
          dataTransfer: {
            types: ['Files'],
            items: [{ kind: 'file', type: '', webkitGetAsEntry: () => folder }],
            files: [],
          },
        }),
      )
    })
    await drop(selector, 'a.pdf')
    expect(names()).toEqual(['a.pdf'])
    await act(async () => {
      read.resolve()
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(names()).toEqual(['a.pdf', 'slow.pdf'])
    expect(document.querySelector('[role="alert"]')).toBeNull()
  },
)

it('says which files were left out and why', async () => {
  await view.render(<Page />)
  await drop('textarea', 'a.pdf', 'setup.exe')
  expect(names()).toEqual(['a.pdf'])
  expect(document.querySelector('[role="alert"]')?.textContent).toContain(
    'setup.exe',
  )
})

it('takes nothing more while the knowledge base is being created', async () => {
  await view.render(<Page disabled />)
  await drop('textarea', 'a.pdf')
  expect(names()).toEqual([])
})

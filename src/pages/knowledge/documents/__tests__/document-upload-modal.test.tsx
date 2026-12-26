import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setProductLanguage } from '@/locales/i18n'
import {
  clearUploads,
  uploadStore,
  watchUploads,
} from '../../uploads/upload-store'
import { DocumentUploadModal } from '../document-upload-modal'

const mocks = vi.hoisted(() => ({ upload: vi.fn(), parse: vi.fn() }))
vi.mock('@/api/knowledge', () => ({
  knowledgeAPI: { document: { uploadFile: mocks.upload, parse: mocks.parse } },
}))

function button(key: string, count = 1) {
  const text = i18n.t(key, { count })
  return [...document.body.querySelectorAll('button')].find(
    (element) => element.textContent?.trim() === text,
  )!
}

async function pick(...files: File[]) {
  const input =
    document.body.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: files })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

/** Choosing and starting; the queue's own rules are tested with the queue. */
describe('document upload dialog', () => {
  let root: Root
  let stopWatching: () => void
  let onClose: ReturnType<typeof vi.fn<() => void>>
  beforeEach(async () => {
    await setProductLanguage('en-US')
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    mocks.upload.mockReset().mockReturnValue(new Promise(() => {}))
    mocks.parse.mockReset().mockResolvedValue(undefined)
    onClose = vi.fn()
    stopWatching = watchUploads('kb')
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    clearUploads()
    stopWatching()
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
  })

  it('hands the native files to the queue and closes without waiting for them', async () => {
    await act(async () =>
      root.render(<DocumentUploadModal kbId="kb" onClose={onClose} />),
    )
    const file = new File(['original bytes'], 'original.txt', {
      type: 'text/plain',
      lastModified: 123,
    })
    await pick(file)
    expect(document.body.textContent).toContain('original.txt')
    expect(document.body.textContent).toContain('14 Bytes')
    expect(mocks.upload).not.toHaveBeenCalled()
    await act(async () =>
      button('knowledge.documents.upload.uploadCount').click(),
    )
    expect(onClose).toHaveBeenCalledOnce()
    expect(mocks.upload).toHaveBeenCalledOnce()
    const [datasetId, sent] = mocks.upload.mock.calls[0]
    expect(datasetId).toBe('kb')
    expect(sent).toBe(file)
    expect(sent.lastModified).toBe(123)
    // The upload belongs to the visit: the dialog going away changes nothing.
    await act(async () => root.render(null))
    expect(uploadStore.getState().items).toMatchObject([
      { status: 'uploading', parse: true },
    ])
    expect(mocks.upload.mock.calls[0][2].signal.aborted).toBe(false)
  })

  it('lists the files it cannot take with the reason, next to those it can', async () => {
    await act(async () =>
      root.render(<DocumentUploadModal kbId="kb" onClose={onClose} />),
    )
    await pick(
      new File(['a'], 'notes.md'),
      new File(['b'], 'setup.exe'),
      new File(['a'], 'notes.md'),
    )
    const alert = document.body.querySelector('[role="alert"]')!
    expect(alert.textContent).toContain(
      i18n.t('knowledge.uploads.reasons.type', { names: 'setup.exe' }),
    )
    expect(alert.textContent).toContain(
      i18n.t('knowledge.uploads.reasons.duplicate', { names: 'notes.md' }),
    )
    expect(button('knowledge.documents.upload.uploadCount', 1)).toBeDefined()
    // A later choice that fits leaves no old complaint behind.
    await pick(new File(['c'], 'more.md'))
    expect(document.body.querySelector('[role="alert"]')).toBeNull()
    expect(button('knowledge.documents.upload.uploadCount', 2)).toBeDefined()
  })

  it('shows files dropped on the page, and starts nothing when it is cancelled', async () => {
    await act(async () =>
      root.render(
        <DocumentUploadModal
          kbId="kb"
          onClose={onClose}
          initial={{
            files: [new File(['a,b'], 'dropped.csv')],
            rejected: [{ name: 'reports/huge.pdf', reason: 'size' }],
          }}
        />,
      ),
    )
    expect(document.body.textContent).toContain('dropped.csv')
    expect(
      document.body.querySelector('[role="alert"]')?.textContent,
    ).toContain('reports/huge.pdf')
    await act(async () => button('knowledge.common.cancel').click())
    expect(onClose).toHaveBeenCalledOnce()
    expect(uploadStore.getState().items).toEqual([])
  })

  it('leaves parsing for later when that is switched off', async () => {
    mocks.upload.mockResolvedValue([{ id: 'doc', name: 'a.txt' }])
    await act(async () =>
      root.render(<DocumentUploadModal kbId="kb" onClose={onClose} />),
    )
    await pick(new File(['a'], 'a.txt'))
    await act(async () =>
      document.body.querySelector<HTMLElement>('[role="switch"]')!.click(),
    )
    await act(async () =>
      button('knowledge.documents.upload.uploadCount').click(),
    )
    expect(uploadStore.getState().items[0]?.status).toBe('done')
    expect(mocks.parse).not.toHaveBeenCalled()
  })

  it.each(['builtin', 'pipeline'] as const)(
    'sends each spreadsheet with its own column roles for %s',
    async (kind) => {
      Element.prototype.scrollIntoView = vi.fn()
      const first = new File(['shared,a.b\n1,2'], 'first.csv', {
        type: 'text/csv',
      })
      const second =
        kind === 'builtin'
          ? new File(['shared,region\n3,4'], 'second.csv', {
              type: 'text/csv',
            })
          : new File(['shared\tshared\tshared_2\n3\t4\t5'], 'second.tsv')
      const selected = kind === 'pipeline' ? 'shared_3' : 'shared'
      await act(async () =>
        root.render(
          <DocumentUploadModal
            kbId="kb"
            table={
              kind === 'builtin' ? { kind } : { kind, suffixes: ['csv', 'tsv'] }
            }
            onClose={onClose}
          />,
        ),
      )
      await pick(first, second)
      await vi.waitFor(() =>
        expect(
          document.body.querySelectorAll('output')[0]?.textContent,
        ).toContain(i18n.t('knowledge.documents.upload.tableHeadersScope')),
      )
      async function choose(label: string, value: string) {
        await act(async () =>
          document.body
            .querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
            .click(),
        )
        await vi.waitFor(() =>
          expect(
            [
              ...document.body.querySelectorAll<HTMLElement>('[role="option"]'),
            ].map((item) => item.textContent?.trim()),
          ).toContain(value),
        )
        await act(async () =>
          [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]
            .find((item) => item.textContent?.trim() === value)!
            .click(),
        )
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 50))
        })
      }
      await choose(
        'first.csv: ' + i18n.t('knowledge.settings.configuration.table.mode'),
        i18n.t('knowledge.settings.configuration.table.manual'),
      )
      await choose(
        'first.csv: shared',
        i18n.t('knowledge.settings.configuration.table.indexing'),
      )
      await choose(
        second.name +
          ': ' +
          i18n.t('knowledge.settings.configuration.table.mode'),
        i18n.t('knowledge.settings.configuration.table.manual'),
      )
      await choose(
        `${second.name}: ${selected}`,
        i18n.t('knowledge.settings.configuration.table.metadata'),
      )
      await act(async () =>
        button('knowledge.documents.upload.uploadCount', 2).click(),
      )
      expect(mocks.upload).toHaveBeenNthCalledWith(
        1,
        'kb',
        first,
        expect.objectContaining({
          parser_config: {
            table_column_mode: 'manual',
            table_column_roles: { shared: 'indexing', 'a.b': 'both' },
          },
        }),
      )
      expect(mocks.upload).toHaveBeenNthCalledWith(
        2,
        'kb',
        second,
        expect.objectContaining({
          parser_config: {
            table_column_mode: 'manual',
            table_column_roles:
              kind === 'builtin'
                ? { shared: 'metadata', region: 'both' }
                : { shared: 'both', shared_3: 'metadata', shared_2: 'both' },
          },
        }),
      )
    },
  )
})

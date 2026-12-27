import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import type { Document } from '@/types/api'
import { DocumentPageModals } from '../components/document-page-modals'
import { ParserMethodCell } from '../parser-method-cell'

const asked = vi.hoisted(() => vi.fn())
vi.mock('../components/document-settings-dialogs', () => {
  asked()
  return {
    DocumentSettingsDialogs: ({
      pageModals,
    }: {
      pageModals: { metadataModalOpen: boolean }
    }) => <p>{pageModals.metadataModalOpen ? 'Open' : 'Closing'}</p>,
  }
})

const view = createReactHarness()
beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

type Props = Parameters<typeof DocumentPageModals>[0]
const renderPage = (metadataModalOpen: boolean) =>
  view.render(
    <>
      <ParserMethodCell
        document={{ id: 'doc-1', name: 'Notes.pdf' } as Document}
        onShowChunkMethodModal={() => undefined}
      />
      <DocumentPageModals
        kbId="kb-1"
        currentKnowledgeBase={null}
        listState={{} as Props['listState']}
        pageModals={{ metadataModalOpen } as Props['pageModals']}
        generate={{ deleteConfirmOpen: false } as Props['generate']}
        navigate={vi.fn()}
        isRenaming={false}
      />
    </>,
  )

it('fetches the settings dialogs on the way to them, and keeps one that closes', async () => {
  await renderPage(false)
  expect(asked).not.toHaveBeenCalled()
  await act(async () => {
    document.querySelector('button')!.focus()
    await vi.dynamicImportSettled()
  })
  expect(asked).toHaveBeenCalledOnce()
  // Nobody has opened one: there is nothing on the page yet.
  expect(document.querySelector('p')).toBeNull()
  // At once, without a "loading" in between.
  await renderPage(true)
  expect(document.querySelector('p')?.textContent).toBe('Open')
  await renderPage(false)
  expect(document.querySelector('p')?.textContent).toBe('Closing')
})

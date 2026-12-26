// @vitest-environment jsdom

import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import {
  ModalContent,
  ModalRoot,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { usePageDrop } from '../use-page-drop'

const onDrop = vi.fn()
const view = createReactHarness()

function Page({ modal }: { modal: boolean }) {
  const count = usePageDrop(onDrop)
  return (
    <>
      <output>{count}</output>
      <ModalRoot open={modal}>
        <ModalContent>
          <ModalTitle>Palette</ModalTitle>
        </ModalContent>
      </ModalRoot>
    </>
  )
}

const drag = (type: 'dragover' | 'drop') => {
  const transfer = {
    types: ['Files'],
    items: [{ kind: 'file' }, { kind: 'file' }],
    dropEffect: 'copy',
  }
  const event = Object.assign(
    new Event(type, { bubbles: true, cancelable: true }),
    { dataTransfer: transfer },
  )
  return act(async () => {
    document.body.dispatchEvent(event)
    return { transfer, prevented: event.defaultPrevented }
  })
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  onDrop.mockClear()
})
afterEach(() => view.cleanup())

it('takes files dropped anywhere on the page', async () => {
  await view.render(<Page modal={false} />)
  await drag('dragover')
  expect(document.querySelector('output')!.textContent).toBe('2')
  const { transfer } = await drag('drop')
  expect(onDrop).toHaveBeenCalledExactlyOnceWith(transfer)
  expect(document.querySelector('output')!.textContent).toBe('0')
})

it('starts nothing behind a modal, and does not leave the page either', async () => {
  await view.render(<Page modal />)
  const over = await drag('dragover')
  expect(over.transfer.dropEffect).toBe('none')
  expect(document.querySelector('output')!.textContent).toBe('0')
  expect((await drag('drop')).prevented).toBe(true)
  expect(onDrop).not.toHaveBeenCalled()
})

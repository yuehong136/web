import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { LinkField } from '../link-field'

vi.mock('@/lib/clipboard', () => ({
  copyToClipboardWithFeedback: async () => true,
}))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

const view = createReactHarness()
const button = () => document.querySelector('button')!
const copy = () => act(async () => button().click())
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
})
afterEach(async () => {
  await view.cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('shows that it copied for the whole time after each press', async () => {
  await view.render(
    <LinkField label="Link" value="https://app.test/a" copyLabel="Copy link" />,
  )
  await copy()
  expect(button().textContent).toBe('common.copied')
  await wait(1500)
  await copy()
  await wait(1500)
  expect(button().textContent).toBe('common.copied')
  await wait(500)
  expect(button().textContent).toBe('Copy link')
})

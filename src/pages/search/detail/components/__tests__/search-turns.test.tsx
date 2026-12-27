import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import type { SearchTurn } from '@/types/search'
import { createSearchTranscript } from '../../hooks/search-transcript'
import type { SearchTurnListProps } from '../search-turn-list'
import { SearchTurnList } from '../search-turns'

/** The rounds' code, which arrives when the test lets it. */
const code = vi.hoisted(() => {
  let arrive!: () => void
  const arrived = new Promise<void>((resolve) => (arrive = resolve))
  return { arrive, arrived, asked: vi.fn() }
})
vi.mock('../search-turn-list', async () => {
  code.asked()
  await code.arrived
  return { SearchTurnList: () => <p>The answer</p> }
})

const view = createReactHarness()
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

it('shows the question in its place until the code for the answer is there', async () => {
  const transcript = createSearchTranscript([
    { id: 'turn-1', query: 'What changed?' } as SearchTurn,
  ])
  expect(code.asked).not.toHaveBeenCalled()
  await view.render(
    <SearchTurnList {...({ transcript } as SearchTurnListProps)} />,
  )
  expect(code.asked).toHaveBeenCalledOnce()
  const pending = document.querySelector('section')!
  expect(pending.getAttribute('aria-busy')).toBe('true')
  expect(pending.querySelector('h3')?.textContent).toBe('What changed?')
  expect(pending.textContent).toContain('Round 1')
  await act(async () => {
    code.arrive()
    await SearchTurnList.preload()
  })
  await vi.waitFor(async () => {
    await act(async () => undefined)
    expect(document.body.textContent).toBe('The answer')
  })
})

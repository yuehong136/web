// @vitest-environment jsdom
import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { datasourceAPI } from '@/api/datasource'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { LinkDataSource } from '../LinkDataSource'

const view = createReactHarness()
let client: QueryClient
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  client.clear()
  vi.restoreAllMocks()
})

it('shows whether each source parses what it brings in, as the service says', async () => {
  vi.spyOn(datasourceAPI.connector, 'listByKb').mockResolvedValue([
    { id: 'on', name: 'Wiki', source: 'notion', status: '1', auto_parse: '1' },
    { id: 'off', name: 'Drive', source: 's3', status: '1', auto_parse: '0' },
  ] as never)
  let answer = () => {}
  const update = vi
    .spyOn(datasourceAPI.connector, 'updateAutoParse')
    .mockReturnValue(new Promise<void>((resolve) => (answer = resolve)))
  await view.render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LinkDataSource kbId="kb" />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await settle()
  const [wiki, drive] =
    document.querySelectorAll<HTMLElement>('[role="switch"]')
  expect(wiki.getAttribute('aria-label')).toContain('Wiki')
  expect(
    document.querySelector('[aria-label="More actions for Wiki"]'),
  ).not.toBeNull()
  expect(wiki.getAttribute('aria-checked')).toBe('true')
  expect(drive.getAttribute('aria-checked')).toBe('false')
  for (const control of [wiki, drive]) {
    expect(control.closest('label')?.classList.contains('items-center')).toBe(
      true,
    )
    expect(control.classList.contains('items-center')).toBe(true)
    expect(control.classList.contains('shrink-0')).toBe(true)
    expect(
      control.firstElementChild?.hasAttribute(
        control === wiki ? 'data-checked' : 'data-unchecked',
      ),
    ).toBe(true)
  }

  await act(async () => wiki.click())
  await settle()
  expect(update).toHaveBeenCalledExactlyOnceWith('on', 'kb', false)
  // The switch follows the click, not the answer; then the list has the word.
  expect(wiki.getAttribute('aria-checked')).toBe('false')
  await act(async () => answer())
  await settle()
  expect(wiki.getAttribute('aria-checked')).toBe('true')
})

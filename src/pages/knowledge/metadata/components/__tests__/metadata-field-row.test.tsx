import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { MetadataFieldRow } from '../metadata-field-row'

const { render, cleanup } = createReactHarness()
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

it('says which field each row action belongs to', async () => {
  await render(
    ['author', 'year'].map((field) => (
      <MetadataFieldRow
        key={field}
        field={field}
        values={[]}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    )),
  )
  expect(
    [...document.querySelectorAll('button')].map((button) =>
      button.getAttribute('aria-label'),
    ),
  ).toEqual(['Edit author', 'Delete author', 'Edit year', 'Delete year'])
})

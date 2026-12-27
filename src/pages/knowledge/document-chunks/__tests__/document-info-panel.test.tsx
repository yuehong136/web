// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { formatDate } from '@/lib/utils'
import { setProductLanguage } from '@/locales/i18n'
import type { ChunkListDocument } from '../types'
import { DocumentInfoPanel } from '../components/document-info-panel'

const view = createReactHarness()

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubEnv('TZ', 'Asia/Shanghai')
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllEnvs()
})

it('shows when the file was added and changed in the time of its reader', async () => {
  const create_time = Date.UTC(2026, 11, 26, 21, 30)
  const update_time = Date.UTC(2026, 11, 27, 1, 15)
  await view.render(
    <DocumentInfoPanel
      docInfo={
        {
          id: 'report',
          name: 'report.pdf',
          suffix: 'pdf',
          size: 2048,
          create_time,
          update_time,
          // The same moments in UTC, which they do not say.
          create_date: '2026-12-26T21:30:00',
          update_date: '2026-12-27T01:15:00',
        } as ChunkListDocument
      }
      selectedChunk={null}
      onClearSelectedChunk={vi.fn()}
      onStartMetaAnnotation={vi.fn()}
    />,
  )
  const rows = [...document.querySelectorAll('dd')].map(
    (item) => item.textContent,
  )
  expect(new Date(create_time).getDate()).toBe(27)
  expect(rows).toContain(formatDate(new Date(create_time)))
  expect(rows).toContain(formatDate(new Date(update_time)))
})

import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { ChunkList } from '../components/chunk-list'
import type { ChunkData } from '../types'

const chunk = (
  chunk_id: string,
  docnm_kwd: string,
  positions: number[][],
): ChunkData =>
  ({
    chunk_id,
    docnm_kwd,
    positions,
    content_with_weight: 'text',
    available_int: 1,
  }) as unknown as ChunkData

let root: Root
let host: HTMLDivElement

const render = (
  row: ChunkData,
  props: Partial<ComponentProps<typeof ChunkList>> = {},
) =>
  act(async () =>
    root.render(
      <ChunkList
        loading={false}
        error={null}
        chunks={[row]}
        filteredChunks={[row]}
        total={1}
        page={1}
        pageSize={10}
        selectedChunk={row}
        selectedChunkIds={[]}
        textMode="full"
        sourceVisible
        onRefetch={vi.fn()}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSelectChunk={vi.fn()}
        onEditChunk={vi.fn()}
        onToggleChunkStatus={vi.fn()}
        onDeleteChunk={vi.fn()}
        onCheckboxChange={vi.fn()}
        onPreviewImage={vi.fn()}
        {...props}
      />,
    ),
  )
const row = () => host.querySelector('[data-chunk-id]')?.textContent

beforeEach(async () => {
  await setProductLanguage('zh-CN')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('calls a chunk located only once the source found its place', async () => {
  const pdf = chunk('c1', 'a.pdf', [[3, 60, 500, 100, 115]])
  await render(pdf)
  expect(row()).not.toContain('原文已定位')
  await render(pdf, { locatedChunkId: 'c1' })
  expect(row()).toContain('原文已定位')
  await render(pdf, { locatedChunkId: 'c1', sourceVisible: false })
  expect(row()).not.toContain('原文已定位')
})

it('names the page or slide a chunk is on, and no page where there is none', async () => {
  await render(chunk('c1', 'a.pdf', [[3, 60, 500, 100, 115]]))
  expect(row()).toContain('第 3 页')
  await render(chunk('c1', 'a.pptx', [[4, 0, 0, 0, 0]]))
  expect(row()).toContain('第 4 张')
  // Other formats carry the chunk's number where the page would be.
  await render(chunk('c1', 'a.md', [[8, 7, 7, 7, 7]]))
  expect(row()).not.toMatch(/第 \d+ [页张]/)
})

it('marks only the confirmed creation after a delayed refresh without changing the active source', async () => {
  const older = chunk('prior', 'study.pdf', [])
  const added = chunk('added', 'study.pdf', [])
  const receipt = { id: 'added', text: 'New paragraph' }
  await render(older, { created: receipt })
  expect(host.querySelector('[data-created]')).toBeNull()
  expect(host.querySelector('output')?.textContent).toContain('New paragraph')
  await render(older, {
    created: receipt,
    chunks: [added, older],
    filteredChunks: [added, older],
  })
  expect(
    host.querySelector('[data-created]')?.getAttribute('data-chunk-id'),
  ).toBe('added')
  expect(
    host.querySelector('[data-active]')?.getAttribute('data-chunk-id'),
  ).toBe('prior')
  expect(row()).toContain('已添加切片')
  await render(older, {
    created: { id: 'prior', text: 'Another addition' },
    chunks: [added, older],
    filteredChunks: [added, older],
  })
  expect(host.querySelectorAll('[data-created]')).toHaveLength(1)
  expect(
    host.querySelector('[data-created]')?.getAttribute('data-chunk-id'),
  ).toBe('prior')
  await render(older)
  expect(host.querySelector('[data-created]')).toBeNull()
})

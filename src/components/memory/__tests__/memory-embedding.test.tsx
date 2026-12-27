import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ModelOwner } from '@/hooks/model-owner'
import { embeddingOptions } from '@/components/models/model-select-options'
import { useMemoryEmbedding } from '../use-memory-embedding'

const state = vi.hoisted(() => ({
  settings: vi.fn(),
}))
vi.mock('@/hooks/use-default-model-request', () => ({
  useDefaultModelRequest: state.settings,
}))

function Choices() {
  const model = useMemoryEmbedding()
  const { knownOptions } = embeddingOptions({}, model)
  return <output>{knownOptions.map((option) => option.value).join(',')}</output>
}

let root: Root
let container: HTMLDivElement
const shared = {
  tenantInfo: { tenant_id: 'me', embd_id: 'vectors@v2@Builtin' },
  builtinEmbedding: 'vectors@v2',
}

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  root = createRoot(container)
  state.settings.mockReturnValue(shared)
})
afterEach(async () => {
  await act(async () => root.unmount())
})

async function render(owner?: string | null) {
  await act(async () =>
    root.render(
      <ModelOwner.Provider value={owner}>
        <Choices />
      </ModelOwner.Provider>,
    ),
  )
  return container.textContent
}

it('uses the exact configured reference on create and edit, including the revision', async () => {
  expect(await render()).toBe('vectors@v2@Builtin')
  expect(await render('me')).toBe('vectors@v2@Builtin')
  expect(await render(null)).toBe('')
  expect(await render('team-owner')).toBe('')
  expect(await render('me')).toBe('vectors@v2@Builtin')
})

it('never offers a stale, failed or unselected default', async () => {
  for (const change of [
    { tenantInfo: null },
    { builtinEmbedding: undefined },
    { isError: true },
    { tenantInfo: { tenant_id: 'me', embd_id: 'a'.repeat(32) } },
  ]) {
    state.settings.mockReturnValue({ ...shared, ...change })
    expect(await render('me')).toBe('')
  }
})

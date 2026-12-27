import { act, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { fetchImageUsage, type ImageUsageSummary } from '@/api/image-usage'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { ImageUsageDialog } from '../image-usage-dialog'

vi.mock('@/api/image-usage', () => ({ fetchImageUsage: vi.fn() }))

let root: Root, container: HTMLDivElement, client: QueryClient
let native: ReturnType<typeof stubNativeDialog>
const metrics = {
  requests: 2,
  successful: 1,
  generated_images: 3,
  unknown_costs: 1,
  cost_usd: 0.03,
}
const summary: ImageUsageSummary = {
  days: 7,
  scope: 'mine',
  can_view_tenant: true,
  totals: metrics,
  groups: 1,
  items: [
    {
      ...metrics,
      source: 'agent',
      operation: 'layers',
      provider: 'VolcEngine',
      model_name: 'image-model',
      agent_id: 'id',
      agent_name: 'Poster',
    },
  ],
}
const click = async (label: string) => {
  const control = Array.from(document.querySelectorAll('button')).find(
    (node) =>
      node.textContent === label || node.getAttribute('aria-label') === label,
  )
  expect(control).toBeDefined()
  await act(async () => control!.click())
  await act(() => vi.dynamicImportSettled())
  await act(async () => {
    await vi.waitFor(() => expect(client.isFetching()).toBe(0))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

/** The page owns the button, as its head shows it. */
function Harness() {
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button
        ref={opener}
        aria-label="Image usage"
        onClick={() => setOpen(true)}
      />
      <ImageUsageDialog
        open={open}
        onOpenChange={setOpen}
        returnFocusRef={opener}
      />
    </>
  )
}

beforeEach(async () => {
  vi.resetAllMocks()
  native = stubNativeDialog()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  client = new QueryClient()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    ),
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  native.restore()
  container.remove()
  vi.unstubAllGlobals()
})

it('loads on demand, labels partial totals, and discards results when denied', async () => {
  vi.mocked(fetchImageUsage)
    .mockResolvedValueOnce(summary)
    .mockRejectedValueOnce(new APIError(403, 'denied', 'private'))
  expect(fetchImageUsage).not.toHaveBeenCalled()
  await click('Image usage')
  expect(fetchImageUsage).toHaveBeenCalledWith(
    { days: 7, scope: 'mine' },
    expect.anything(),
  )
  expect(document.body.textContent).toContain('Poster')
  expect(document.body.textContent).toContain('Split layers')
  expect(document.body.textContent).toContain('$0.03')
  expect(document.body.textContent).toContain('unknown cost')
  await click('Tenant total')
  expect(fetchImageUsage).toHaveBeenLastCalledWith(
    { days: 7, scope: 'tenant' },
    expect.anything(),
  )
  expect(document.querySelector('[role="alert"]')).toBeTruthy()
  expect(document.body.textContent).not.toContain('Poster')
  expect(document.body.textContent).not.toContain('private')
})

it('separates Ark estimates from recorded dollars and counts only the remaining unknowns', async () => {
  const estimate = {
    requests: 1,
    cost_cny: 0.44,
    input_cny: 0.05,
    output_cny: 0.39,
    cost_usd: 0.062857144,
  }
  vi.mocked(fetchImageUsage).mockResolvedValue({
    ...summary,
    totals: { ...metrics, estimate },
    items: [{ ...summary.items[0], estimate }],
  })
  await click('Image usage')
  expect(document.body.textContent).toContain('$0.03')
  expect(document.body.textContent).toContain('Ark list prices')
  expect(document.body.textContent).toContain('0.44')
  expect(document.body.textContent).not.toMatch(/unknown cost|excluded|0\.09/)
  await act(async () => {
    await setProductLanguage('zh-CN')
  })
  expect(document.body.textContent).toContain('未计入已知费用')
  expect(document.body.textContent).not.toContain('费用未知')
})

it('shows an empty period, retries after failure, and excludes tenant controls for a member', async () => {
  const empty = {
    ...summary,
    can_view_tenant: false,
    items: [],
    groups: 0,
    totals: {
      requests: 0,
      successful: 0,
      generated_images: 0,
      unknown_costs: 0,
      cost_usd: null,
    },
  }
  vi.mocked(fetchImageUsage)
    .mockRejectedValueOnce(new Error('private'))
    .mockResolvedValue(empty)
  await click('Image usage')
  expect(document.body.textContent).toContain('Could not load image usage')
  await click(i18n.t('common.retry'))
  expect(document.body.textContent).toContain('No image requests')
  expect(document.body.textContent).not.toContain('Tenant total')
  await act(async () => {
    await setProductLanguage('zh-CN')
  })
  await click('近 30 天')
  expect(fetchImageUsage).toHaveBeenLastCalledWith(
    { days: 30, scope: 'mine' },
    expect.anything(),
  )
  expect(document.body.textContent).toContain('这段时间没有出图请求')
})

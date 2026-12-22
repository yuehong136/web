import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { APIError } from '@/api/client'
import { skillImports, type ImportPreview } from '@/api/skill-import'
import {
  id,
  preview,
  review,
  blocked,
  operation,
  revision,
  root as folder,
} from '@/api/__tests__/helpers/skill-import'
import { SkillImport } from '../skill-import'
import { defaults, prepare } from '../import-model'

let root: Root,
  host: HTMLDivElement,
  client: QueryClient,
  dialog: ReturnType<typeof stubNativeDialog>
const close = vi.fn(),
  done = vi.fn()
const el = (q: string) =>
  document.querySelector<HTMLElement>('dialog[open] ' + q)
const btn = (label: string) =>
  Array.from(
    document.querySelectorAll<HTMLButtonElement>('dialog[open] button'),
  ).find((b) => b.textContent?.trim() === label)
const check = () => el('[role=checkbox]')
async function wait(ok: () => boolean) {
  const end = Date.now() + 1800
  while (!ok() && Date.now() < end)
    await act(async () => new Promise<void>((r) => setTimeout(r, 12)))
  expect(ok()).toBe(true)
}
async function click(label: string) {
  const b = btn(label)
  expect(b, label).toBeDefined()
  await act(async () => b?.click())
}
async function start() {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SkillImport
          space={id}
          spaceName="Private"
          onClose={close}
          onAccepted={done}
        />
      </QueryClientProvider>,
    ),
  )
  await click('填入品牌指南示例')
  await click('预览来源')
}
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  dialog = stubNativeDialog()
  client = new QueryClient()
  close.mockClear()
  done.mockClear()
  await changeLanguage('zh-CN')
  vi.spyOn(skillImports, 'preview').mockResolvedValue(preview)
  vi.spyOn(skillImports, 'install').mockResolvedValue(operation)
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  dialog.restore()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('shows the untrusted excerpt as plain text and requires new approval after review changes', async () => {
  vi.mocked(skillImports.install).mockRejectedValueOnce(
    new APIError(409, 'IMPORT_CHANGED', 'private'),
  )
  await start()
  await wait(() => !!check())
  expect(el('.si-report img')).toBeNull()
  expect(el('.si-report pre')?.textContent).toBe(review.excerpt)
  expect(btn('仅安装此版本')?.disabled).toBe(true)
  await act(async () => check()?.click())
  await click('仅安装此版本')
  await wait(() => !!btn('重新核对'))
  expect(el('[role=alert]')?.textContent).toContain('已变化')
  expect(close).not.toHaveBeenCalled()
  await click('重新核对')
  await wait(() => !!check())
  expect(btn('仅安装此版本')?.disabled).toBe(true)
  await act(async () => check()?.click())
  await click('仅安装此版本')
  await wait(() => done.mock.calls.length === 1)
  expect(done).toHaveBeenCalledWith(operation)
  const calls = vi.mocked(skillImports.install).mock.calls
  expect(calls[1][3]).toBe(calls[0][3])
  expect(close).toHaveBeenCalledOnce()
})

it('retains the pinned selection and selects the version field on conflict', async () => {
  vi.mocked(skillImports.preview).mockResolvedValueOnce({
    ...preview,
    review: { ...review, conflict: true },
  })
  await start()
  await wait(() => !!btn('修改版号'))
  expect(check()).toBeNull()
  const edit = btn('修改版号')
  await click('修改版号')
  const version = () => el('form input:last-of-type[value="1.0.0"]')
  await wait(() => !!version() && document.activeElement === version())
  expect(btn('预览来源')).not.toBe(edit)
  expect(skillImports.preview).toHaveBeenCalledOnce()
  await click('预览来源')
  await wait(() => !!check())
  expect(vi.mocked(skillImports.preview).mock.calls[1][1].spec).toMatchObject({
    revision,
    root: folder,
  })
})
it('never offers installation or a consent control when safety checks block a package', async () => {
  vi.mocked(skillImports.preview).mockResolvedValueOnce(blocked)
  await start()
  await wait(() => !!el('.si-warnings'))
  expect(btn('仅安装此版本')).toBeUndefined()
  expect(check()).toBeNull()
  expect(skillImports.install).not.toHaveBeenCalled()
})
it('retains address on a download failure and aborts an in-flight read on cancel', async () => {
  vi.mocked(skillImports.preview)
    .mockRejectedValueOnce(
      new APIError(502, 'IMPORT_SOURCE_UNAVAILABLE', 'private'),
    )
    .mockImplementationOnce(() => new Promise<ImportPreview>(() => {}))
  await start()
  await wait(() => !!el('[role=alert]'))
  expect(el('[role=alert]')?.textContent).toContain('暂时')
  expect((el('form input') as HTMLInputElement).value).toContain(
    'anthropics/skills',
  )
  await click('预览来源')
  await wait(() => vi.mocked(skillImports.preview).mock.calls.length === 2)
  const signal = vi.mocked(skillImports.preview).mock.calls[1][2]
  await click('取消')
  expect(signal?.aborted).toBe(true)
  expect(close).toHaveBeenCalledOnce()
})
it('keeps folder paths relative and rejects mixed roots, untrusted links and ambiguous selections', () => {
  const file = (path: string) =>
    Object.defineProperty(
      new File(['test'], 'SKILL.md'),
      'webkitRelativePath',
      { value: path },
    )
  const files = [file('lan/SKILL.md'), file('lan/teal/SKILL.md')]
  const dir = { ...defaults, kind: 'directory' as const, files }
  expect(prepare(dir).spec.paths).toEqual(['SKILL.md', 'teal/SKILL.md'])
  expect(() =>
    prepare({ ...dir, files: [...files, file('other/SKILL.md')] }),
  ).toThrow()
  expect(() => prepare({ ...dir, files: [...files, ...files] })).toThrow()
  expect(() => prepare({ ...dir, kind: 'markdown' })).toThrow()
  expect(() => prepare({ ...dir, version: '01.1.0' })).toThrow()
  expect(() =>
    prepare({
      ...defaults,
      locator: 'https://github.com.evil.example/test/test',
    }),
  ).toThrow()
  expect(() =>
    prepare({
      ...defaults,
      locator: 'https://github.com/user/test?token=private',
    }),
  ).toThrow()
})

it.each([
  [false, '与最近安装的 0.9.0 对比（未启用）'],
  [undefined, '与已启用的 0.9.0 对比'],
] as const)(
  'labels the exact baseline before approval (active %s)',
  async (active, caption) => {
    vi.mocked(skillImports.preview).mockResolvedValueOnce({
      ...preview,
      review: {
        ...review,
        difference: {
          ...review.difference,
          added: [],
          changed: ['SKILL.md'],
          previous: {
            id,
            version: '0.9.0',
            digest: review.digest,
            reviewed: true,
            active,
          },
        },
      },
    })
    await start()
    await wait(() => !!check())
    expect(el('.si-changes h3')?.textContent).toBe(caption)
    expect(el('.si-changes')?.textContent).toContain('SKILL.md')
    expect(btn('仅安装此版本')?.disabled).toBe(true)
  },
)

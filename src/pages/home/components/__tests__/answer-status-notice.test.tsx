import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import i18n, { setProductLanguage } from '@/locales/i18n'
import type { AnswerStatus } from '../../types'
import { AnswerStatusNotice } from '../answer-status-notice'

let root: Root
let host: HTMLDivElement

const render = (status?: AnswerStatus) =>
  act(async () => root.render(<AnswerStatusNotice status={status} />))
const notice = () => host.querySelector<HTMLElement>('[data-answer-status]')

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('zh-CN')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

it('renders nothing for an answer that completed', async () => {
  await render(undefined)

  expect(host.innerHTML).toBe('')
})

it('states the category in words and what becomes of the part that arrived', async () => {
  await render({ kind: 'network', partial: true })

  expect(notice()?.dataset.answerStatus).toBe('network')
  expect(notice()?.textContent).toBe(
    i18n.t('home.answerStatus.network') + i18n.t('chat.stream.pageOnly'),
  )
  // 图标只作装饰，状态由文字表达而不是颜色
  expect(notice()?.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
    'true',
  )
  // 它在对话的 polite log 区域里随消息播报，不另设 alert 打断朗读
  expect(notice()?.getAttribute('role')).toBeNull()
})

it('promises no more than each kind of conversation keeps', async () => {
  const text = async (inApp: boolean) => {
    await act(async () =>
      root.render(
        <AnswerStatusNotice
          status={{ kind: 'stopped', partial: true }}
          inApp={inApp}
        />,
      ),
    )
    return notice()?.textContent
  }
  // An app conversation is stored without its unfinished answers.
  expect(await text(true)).toBe(
    '已停止接收回答没说完的回答不会保存，需要的话先复制，或再问一次。',
  )
  // Without an app nothing is stored; the page holds what arrived.
  expect(await text(false)).toBe(
    '已停止接收回答收到的内容只在页面打开期间保留，需要的话先复制，或再问一次。',
  )
})

it('leaves out the partial note when nothing had arrived', async () => {
  await render({ kind: 'unauthorized', partial: false })

  expect(notice()?.textContent).toBe(i18n.t('home.answerStatus.unauthorized'))
})

it('follows the product language', async () => {
  await setProductLanguage('en-US')
  await render({ kind: 'stopped', partial: false })

  expect(notice()?.textContent).toBe('Stopped receiving the reply.')
})

const renderWithRetry = (status: AnswerStatus, onRetry: () => void) =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/home']}>
        <Routes>
          <Route
            path="/home"
            element={<AnswerStatusNotice status={status} onRetry={onRetry} />}
          />
          <Route path="/auth/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>,
    ),
  )
const recovery = () =>
  host.querySelector<HTMLButtonElement>('[data-answer-recovery]')

it('offers an inline retry for a failed answer, even with no text', async () => {
  const onRetry = vi.fn()
  await renderWithRetry({ kind: 'server_error', partial: false }, onRetry)

  expect(recovery()?.dataset.answerRecovery).toBe('retry')
  expect(recovery()?.textContent).toBe(i18n.t('chat.stream.retry'))
  await act(async () => recovery()!.click())
  expect(onRetry).toHaveBeenCalledOnce()
})

it('asks to retry later on a rate limit, without inventing a countdown', async () => {
  await renderWithRetry({ kind: 'rate_limited', partial: false }, vi.fn())

  expect(recovery()?.dataset.answerRecovery).toBe('retryLater')
  expect(notice()?.textContent).toContain(i18n.t('chat.stream.rateLimitedHint'))
  expect(notice()?.textContent).not.toMatch(/\d+\s*(s|秒)/)
})

it('sends an expired session to sign in instead of retrying', async () => {
  const onRetry = vi.fn()
  await renderWithRetry({ kind: 'unauthorized', partial: false }, onRetry)

  expect(recovery()?.dataset.answerRecovery).toBe('signIn')
  await act(async () => recovery()!.click())
  expect(onRetry).not.toHaveBeenCalled()
  expect(host.textContent).toBe('Login page')
})

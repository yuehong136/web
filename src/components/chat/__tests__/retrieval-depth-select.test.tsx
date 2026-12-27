import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RetrievalDepth } from '@/api/conversation'
import { setProductLanguage, ensureLocaleLoaded } from '@/locales/i18n'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import { stubChatDOM } from './chat-dom'
import { RetrievalDepthSelect } from '../retrieval-depth-select'

let root: Root
let restore: () => void
let host: HTMLDivElement

beforeEach(() => {
  stubChatDOM()
  restore = installFloatingDom()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  restore()
  vi.unstubAllGlobals()
  await setProductLanguage('en-US')
})

const trigger = () =>
  host.querySelector<HTMLButtonElement>('[role="combobox"]')!
async function keydown(key: string, target = document.activeElement) {
  await act(async () => {
    target?.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
const options = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).filter(
    (el) => !el.closest('[hidden], [inert]'),
  )

it.each([
  ['en-US', 'Next question only', 'Standard', 'Very high', 'standard search'],
  ['zh-CN', '仅下一次提问', '常规检索', '极高', '常规检索'],
  ['ko-KR', '다음 질문에만 적용', '기본 검색', '매우 높음', '기본 검색'],
] as const)(
  'describes all choices in %s without changing the selected label',
  async (language, group, off, highest, standard) => {
    await setProductLanguage(language)
    await ensureLocaleLoaded(language, ['chat'])
    const onChange = vi.fn()
    await act(async () =>
      root.render(<RetrievalDepthSelect value={0} onChange={onChange} />),
    )
    expect(trigger().textContent).toBe(off)
    await keydown('ArrowDown', trigger())
    expect(document.querySelector('[role="group"]')?.textContent).toContain(
      group,
    )
    const choices = options()
    expect(choices).toHaveLength(6)
    expect(choices[1].getAttribute('aria-label')).toBe(off)
    expect(choices[1].getAttribute('aria-description')).toContain(standard)
    expect(choices.at(-1)?.getAttribute('aria-label')).toBe(highest)
    const descriptions = choices.map((option) =>
      option.getAttribute('aria-description'),
    )
    expect(new Set(descriptions).size).toBe(6)
    choices.forEach((option, index) => {
      expect(descriptions[index]).toBeTruthy()
      expect(option.textContent).toContain(descriptions[index])
    })
    await keydown('Escape')
    expect(onChange).not.toHaveBeenCalled()
  },
)

it('distinguishes off from inheriting the app on the next question', async () => {
  await setProductLanguage('en-US')
  const changes: (RetrievalDepth | undefined)[] = []
  function Surface() {
    const [depth, setDepth] = useState<RetrievalDepth>()
    return (
      <RetrievalDepthSelect
        value={depth}
        onChange={(value) => {
          changes.push(value)
          setDepth(value)
        }}
      />
    )
  }
  await act(async () => root.render(<Surface />))
  for (const index of [1, 2, 3, 4, 5, 0]) {
    await keydown('ArrowDown', trigger())
    await act(async () => options()[index].click())
  }
  expect(changes).toEqual([0, 1, 2, 3, 4, undefined])
  expect(trigger().textContent).toBe('Search depth')
})

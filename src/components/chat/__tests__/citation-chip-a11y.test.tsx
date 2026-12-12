import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { CitationChip, createCitationChipComponent } from '../citation-chip'

const chunk: ReferenceChunk = {
  id: 'chunk-0',
  content: '<p>HarnessX 在五个基准上评测。</p>',
  document_id: 'doc-1',
  document_name: 'harness.pdf',
  dataset_id: 'kb-1',
}

let root: Root
let container: HTMLDivElement

// Wait for pending unmounts before checking the return target.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
const trigger = () => container.querySelector<HTMLButtonElement>('sup > button')
const popover = () => document.querySelector<HTMLElement>('[role="dialog"]')

beforeEach(async () => {
  await setProductLanguage('zh-CN')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.useRealTimers()
  container.remove()
  vi.unstubAllGlobals()
})

const pointAtMarker = async (
  type: 'pointerover' | 'pointerout',
  draft: HTMLInputElement,
) => {
  const button = trigger()!
  await act(async () => {
    button.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerType: 'mouse' }),
    )
    button.dispatchEvent(
      new MouseEvent(type === 'pointerover' ? 'mouseenter' : 'mouseleave', {
        relatedTarget: draft,
        clientX: 120,
        clientY: 80,
      }),
    )
    if (type === 'pointerout')
      draft.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          clientX: 200,
          clientY: 200,
        }),
      )
    await vi.advanceTimersByTimeAsync(150)
  })
  await act(async () => vi.advanceTimersByTimeAsync(10))
}

describe('CitationChip accessibility', () => {
  it('is a native button named after the citation number and document', async () => {
    await act(async () =>
      root.render(<CitationChip chunks={[chunk]} references={[chunk]} />),
    )

    const button = trigger()!
    // 原生 button：Tab 可聚焦，Enter / Space 由浏览器转成点击
    expect(button.type).toBe('button')
    expect(button.tabIndex).toBe(0)
    // The chip shows the number. Its full accessible name includes the file.
    expect(button.textContent).toBe('1')
    expect(button.dataset.citationNumber).toBe('1')
    expect(button.getAttribute('aria-label')).toBe('引用 1：harness.pdf')
  })

  it('falls back to the unknown document name and localizes to English', async () => {
    const unnamed = { ...chunk, document_name: '', reference_index: 3 }
    await act(async () =>
      root.render(
        <CitationChip
          chunks={[unnamed]}
          references={[unnamed]}
          onViewDetail={vi.fn()}
          onCopy={vi.fn()}
        />,
      ),
    )
    expect(trigger()!.getAttribute('aria-label')).toBe('引用 3：未知文档')

    await act(async () => setProductLanguage('en-US'))
    expect(trigger()!.getAttribute('aria-label')).toBe(
      'Citation 3: Unknown document',
    )
    await act(async () => trigger()!.click())
    // 原文入口是链接，复制与详情是按钮；图标按钮以 aria-label 命名
    const actions = [...popover()!.querySelectorAll('button, a')].map(
      (element) =>
        `${element.tagName.toLowerCase()}:${
          element.getAttribute('aria-label') ?? element.textContent?.trim()
        }`,
    )
    expect(actions).toEqual([
      'button:Copy',
      'a:Open document',
      'button:View in panel',
      'button:Close',
    ])
  })

  it('leaves draft focus alone on hover and pins the card on the first click', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () =>
      root.render(
        <>
          <input aria-label="Draft" />
          <CitationChip chunks={[chunk]} references={[chunk]} />
        </>,
      ),
    )
    const draft = container.querySelector('input')!
    const button = trigger()!
    const preview = () =>
      document.querySelector(
        '[data-slot="hover-card-content"] [data-citation-card]',
      )
    draft.focus()
    await pointAtMarker('pointerover', draft)
    expect(preview()?.textContent).toContain('harness.pdf')
    expect(popover()).toBeNull()
    expect(document.activeElement).toBe(draft)
    await pointAtMarker('pointerout', draft)
    expect(preview()).toBeNull()
    expect(popover()).toBeNull()
    expect(document.activeElement).toBe(draft)
    await pointAtMarker('pointerover', draft)
    expect(preview()).not.toBeNull()
    await act(async () => button.click())
    await pointAtMarker('pointerout', draft)
    expect(popover()).not.toBeNull()
    expect(preview()).toBeNull()
    expect(document.querySelectorAll('[data-citation-card]')).toHaveLength(1)
  })

  it('pins a hovered group on its next source and restores focus from the close control', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const pair = [
      chunk,
      {
        ...chunk,
        id: 'chunk-1',
        document_name: 'second.md',
        content: 'Second',
        similarity: 0,
      },
    ]
    await act(async () =>
      root.render(
        <>
          <input aria-label="Draft" />
          <CitationChip chunks={pair} references={pair} />
        </>,
      ),
    )
    const draft = container.querySelector('input')!
    draft.focus()
    await pointAtMarker('pointerover', draft)
    expect(document.activeElement).toBe(draft)
    const next = () =>
      document.querySelector<HTMLButtonElement>('[data-citation-action=next]')!
    const prev = () =>
      document.querySelector<HTMLButtonElement>(
        '[data-citation-action=previous]',
      )!
    expect(prev().tabIndex).toBe(-1)
    expect(next().tabIndex).toBe(0)
    await act(async () => next().click())
    await pointAtMarker('pointerout', draft)
    expect(trigger()?.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[data-citation-card]')).toHaveLength(1)
    expect(popover()?.textContent).toContain('second.md')
    expect(popover()?.textContent).toContain('相关度 0%')
    expect(prev().tabIndex).toBe(0)
    expect(next().tabIndex).toBe(-1)
    const press = async (key: string) =>
      act(async () => {
        next().dispatchEvent(
          new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
          }),
        )
      })
    await press('ArrowRight')
    expect(popover()?.textContent).toContain('second.md')
    await press('ArrowLeft')
    expect(popover()?.textContent).toContain('harness.pdf')
    expect(popover()?.querySelector('[data-reference-details]')).toBeNull()
    expect(popover()?.querySelector('[data-citation-action=copy]')).toBeNull()
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[data-citation-close]')!
        .click(),
    )
    await act(async () => vi.advanceTimersByTimeAsync(400))
    expect(document.querySelector('[data-citation-card]')).toBeNull()
    expect(trigger()?.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger())
  })

  it('leaves an explicitly opened citation in charge when passing another marker', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () =>
      root.render(
        <>
          <input aria-label="Draft" />
          <CitationChip chunks={[chunk]} references={[chunk]} />
          <CitationChip chunks={[chunk]} references={[chunk]} />
        </>,
      ),
    )
    const second =
      container.querySelectorAll<HTMLButtonElement>('sup > button')[1]
    await act(async () => second.click())
    await pointAtMarker('pointerover', container.querySelector('input')!)
    expect(second.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[data-citation-card]')).toHaveLength(1)
    expect(document.querySelector('[data-slot=hover-card-content]')).toBeNull()
  })

  it('opens a named popover and returns focus to the marker on Escape', async () => {
    const onCopy = vi.fn()
    await act(async () =>
      root.render(
        <CitationChip chunks={[chunk]} references={[chunk]} onCopy={onCopy} />,
      ),
    )
    const button = trigger()!
    button.focus()
    await act(async () => button.click())
    await settle()

    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(popover()?.getAttribute('aria-label')).toBe('引用 1：harness.pdf')
    await vi.waitFor(() =>
      expect(popover()?.contains(document.activeElement)).toBe(true),
    )
    expect(popover()?.textContent).toContain('HarnessX 在五个基准上评测。')

    const copy = [...popover()!.querySelectorAll('button')].find(
      (element) => element.getAttribute('aria-label') === '复制',
    )!
    expect(copy.type).toBe('button')
    await act(async () => copy.click())
    expect(onCopy).toHaveBeenCalledWith('HarnessX 在五个基准上评测。')

    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      )
    })
    await settle()

    expect(popover()).toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await vi.waitFor(() => expect(document.activeElement).toBe(button))
  })

  it('keeps an unresolved citation as plain superscript text', async () => {
    const Sup = createCitationChipComponent([chunk], {})
    await act(async () => root.render(<Sup>{'4'}</Sup>))

    const sup = container.querySelector('sup')!
    expect(sup.textContent).toBe('5')
    expect(sup.querySelector('button')).toBeNull()
    expect(container.querySelector('[aria-haspopup]')).toBeNull()
  })
})

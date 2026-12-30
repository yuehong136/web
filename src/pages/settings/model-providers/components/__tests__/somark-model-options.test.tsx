import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { changeLanguage } from '@/locales/i18n'
import { InstanceModelEditor } from '../instance-model-editor'
import { SOMARK_DEFAULTS } from '../somark-config'
import { discoveredModelRegistration } from '../instance-payload'

afterEach(() => vi.unstubAllGlobals())

it.each([
  ['en-US', 'Chemical structures', 'Image'],
  ['zh-CN', '化学结构式', '图片'],
  ['ko-KR', '화학 구조식', '이미지'],
] as const)(
  'edits scoped OCR settings with translated format labels in %s',
  async (language, label, imageLabel) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    await changeLanguage(language)
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    const save = vi.fn()
    const extra = {
      ...SOMARK_DEFAULTS,
      somark_image_format: 'base64' as const,
      somark_enable_table_image: false,
      somark_keep_header_footer: true,
    }
    const model = {
      name: 'reports',
      model_types: ['ocr' as const],
      max_tokens: 0,
      is_tools: false,
      extra: { ...extra, verify: 'success' as const },
    }
    const input = {
      model_name: 'reports',
      model_types: ['ocr' as const],
      max_tokens: 0,
      is_tools: false,
      extra: { ...extra, somark_cs_format: 'image' as const },
    }
    try {
      await act(async () =>
        root.render(
          <InstanceModelEditor
            provider="SoMark"
            model={model}
            onSubmit={save}
            submitLabel="Save"
          />,
        ),
      )
      expect(host.textContent).toContain(label)
      expect(host.querySelector('output[id$="cs"]')?.textContent).toBe(
        imageLabel,
      )
      expect(host.textContent).toContain('base64')
      expect(host.querySelector('[id$="-tools"]')).toBeNull()
      expect(host.querySelectorAll('[role=switch]')).toHaveLength(7)
      expect(
        host
          .querySelector('[id$="somark_enable_table_image"]')
          ?.getAttribute('aria-checked'),
      ).toBe('false')
      const descriptions = host.querySelector<HTMLButtonElement>(
        '[id$="somark_enable_image_understanding"]',
      )!
      expect(descriptions.getAttribute('aria-checked')).toBe('true')
      await act(async () => descriptions.click())
      await act(async () =>
        host.querySelector<HTMLButtonElement>('button[type=submit]')!.click(),
      )
      expect(save).toHaveBeenCalledExactlyOnceWith({
        ...input,
        extra: { ...input.extra, somark_enable_image_understanding: false },
      })
      expect(model.extra.somark_enable_image_understanding).toBe(true)
      const candidate = discoveredModelRegistration({
        ...input,
        extra: { ...input.extra, ...model.extra },
      })
      expect(candidate).toEqual(input)
      await act(async () =>
        root.render(
          <InstanceModelEditor
            key="staged"
            provider="SoMark"
            draft={candidate}
            onSubmit={save}
            submitLabel="Apply"
          />,
        ),
      )
      expect(
        host
          .querySelector('[id$="somark_enable_table_image"]')
          ?.getAttribute('aria-checked'),
      ).toBe('false')
      await act(async () =>
        host.querySelector<HTMLButtonElement>('button[type=submit]')!.click(),
      )
      expect(save).toHaveBeenLastCalledWith(input)
    } finally {
      await act(async () => root.unmount())
      host.remove()
    }
  },
)

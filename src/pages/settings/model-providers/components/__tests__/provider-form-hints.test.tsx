import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import i18n, { changeLanguage } from '@/locales/i18n'
import { ProviderFormFields } from '../provider-form-fields'
import { createProviderDraft } from '../provider-form-schema'
import { buildProviderFormCandidate } from '../provider-form-candidate'

afterEach(() => vi.unstubAllGlobals())

async function render(provider: string, local = false) {
  const container = document.createElement('div')
  const draft = createProviderDraft(provider)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  const root = createRoot(container)
  await act(async () =>
    root.render(
      <ProviderFormFields
        provider={provider}
        local={local}
        editing={false}
        draft={draft}
        showKey={false}
        setShowKey={vi.fn()}
        change={vi.fn()}
      />,
    ),
  )
  const fields = container.cloneNode(true) as HTMLDivElement
  await act(async () => root.unmount())
  return fields
}

it('uses password manager hints only for credentials, addresses, and credential identifiers', async () => {
  await changeLanguage('en-US')
  const group = await render('MiniMax')
  const key = group.querySelector<HTMLInputElement>('input[type=password]')!
  expect(key.placeholder).toBe('Enter an API key')
  expect(key.autocomplete).toBe('new-password')
  expect(
    group.querySelector<HTMLInputElement>('input[type=text]')!.autocomplete,
  ).toBe('new-password')
  const local = await render('Ollama', true)
  expect(
    local.querySelector<HTMLInputElement>('#local-model-url')!.autocomplete,
  ).toBe('new-password')
  expect(
    local.querySelector<HTMLInputElement>('#local-model-key')!.autocomplete,
  ).toBe('new-password')
  expect(
    local.querySelector<HTMLInputElement>('#local-model-name')!.autocomplete,
  ).not.toBe('new-password')
  for (const provider of [
    'PaddleOCR',
    'OpenDataLoader',
    'Mistral OCR',
    'SoMark',
  ]) {
    const editor = await render(provider)
    expect(
      editor.querySelector<HTMLInputElement>('input[type=password]')!
        .autocomplete,
    ).toBe('new-password')
    expect(
      editor.querySelector<HTMLInputElement>(
        'input[type=url], #opendataloader-api-server',
      )!.autocomplete,
    ).toBe('new-password')
  }
})

it('translates key and voice hints and accepts a Fish Audio default voice', async () => {
  for (const [language, message] of [
    ['en-US', 'Leave blank'],
    ['zh-CN', '留空'],
    ['ko-KR', '비워'],
  ] as const) {
    await changeLanguage(language)
    const form = await render('Fish Audio')
    const reference = form.querySelector<HTMLInputElement>(
      'input[placeholder]:not([type=password])',
    )!
    expect(reference.required).toBe(false)
    expect(reference.placeholder).toContain(message)
    expect(
      form.querySelector<HTMLInputElement>('input[type=password]')!.placeholder,
    ).toBe(i18n.t('settings.models.form.apiKeyPlaceholder'))
  }
  const draft = {
    ...createProviderDraft('Fish Audio'),
    modelName: 'speech',
    fishAudioAk: 'local-fixture',
  }
  expect(
    buildProviderFormCandidate('Fish Audio', draft, false, false),
  ).toMatchObject({ ok: true, fields: { fish_audio_refid: '' } })
})

import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { ApiKeyModal } from '../api-key-modal'
import { buildConnectionCandidate } from '../instance-payload'
import { buildMistralOcrCandidate } from '../mistral-ocr-config'
import { createProviderDraft } from '../provider-form-schema'

const provider = 'Mistral OCR'

it('sends only the selected PDF model, keeping the key out of visible text', async () => {
  const native = stubNativeDialog()
  const element = document.createElement('div')
  document.body.append(element)
  const root = createRoot(element)
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }))
  const verify = vi.fn().mockResolvedValue({ isValid: true })
  const save = vi.fn().mockResolvedValue(undefined)
  const find = (text: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
      (row) => row.textContent === text,
    )!
  try {
    await setProductLanguage('en-US')
    await act(async () =>
      root.render(
        <StrictMode>
          <ApiKeyModal
            providerName={provider}
            isOpen
            onClose={vi.fn()}
            onSave={save}
            onVerify={verify}
          />
        </StrictMode>,
      ),
    )
    expect(document.body.textContent).toContain('mistral-ocr-latest')
    expect(
      document.querySelector<HTMLInputElement>('input[type="url"]')!.value,
    ).toBe('https://api.mistral.ai/v1')
    await act(async () => find('Test connection').click())
    expect(verify).not.toHaveBeenCalled()
    const key = document.querySelector<HTMLInputElement>(
      'input[type="password"]',
    )!
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(key, 'fixture-mistral-key')
      key.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () =>
      document.querySelector<HTMLButtonElement>('[role="switch"]')!.click(),
    )
    await act(async () => find('Test connection').click())
    expect(verify).toHaveBeenCalledTimes(1)
    await act(async () => find('Save').click())
    const args = save.mock.calls[0]
    expect(args).toEqual(verify.mock.calls[0])
    const data = buildConnectionCandidate(
      provider,
      args[0],
      args[1],
      args[2],
      '',
    )
    expect(data.model_ids).toEqual(['mistral-ocr-latest'])
    expect(JSON.parse(data.api_key!)).toEqual({
      api_key: 'fixture-mistral-key',
      mistral_ocr_table_format: 'html',
      mistral_ocr_keep_header_footer: true,
    })
    expect(data.custom_model).toBeUndefined()
    expect(document.body.textContent).not.toContain('fixture-mistral-key')
  } finally {
    await act(async () => root.unmount())
    element.remove()
    native.restore()
    vi.unstubAllGlobals()
  }
})

it('keeps a private endpoint and rejects credential-bearing or malformed URLs', () => {
  const draft = createProviderDraft(
    provider,
    undefined,
    'https://proxy.invalid/private/v1/',
  )
  draft.apiKey = 'controlled'
  draft.mistralFormat = 'markdown'
  const outcome = buildMistralOcrCandidate(draft)
  expect(outcome.ok && outcome.baseUrl).toBe('https://proxy.invalid/private/v1')
  expect(outcome.ok && outcome.fields.api_key).toMatchObject({
    mistral_ocr_table_format: 'markdown',
    mistral_ocr_keep_header_footer: false,
  })
  for (const baseUrl of [
    '',
    '//proxy.invalid',
    'javascript:1',
    'https://user@proxy.invalid',
    'https://proxy.invalid?token=secret',
    'http://proxy.invalid#fragment',
  ]) {
    expect(buildMistralOcrCandidate({ ...draft, baseUrl }).ok).toBe(false)
  }
})

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '@/locales/i18n'
import { buildConnectionCandidate } from '../instance-payload'
import { buildProviderFormCandidate } from '../provider-form-candidate'
import { createProviderDraft, getProviderFields } from '../provider-form-schema'
import { ProviderRegionField } from '../provider-region-field'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
it('shows the effective Huawei and Hunyuan endpoints, switches regions and keeps other providers independent', async () => {
  const host = document.createElement('section')
  document.body.append(host)
  const root = createRoot(host)
  const onChange = vi.fn()
  const urls = {
    default: 'https://tokenhub.tencentmaas.com/v1',
    'default-backup': 'https://tokenhub.tencentmaas.cn/v1',
    intl: 'https://tokenhub-intl.tencentmaas.com/v1',
    'intl-backup': 'https://tokenhub-intl.tencentmaas.cn/v1',
    'cn-southwest-2': 'https://api.modelarts-maas.com',
    'ap-southeast-1': 'https://api-ap-southeast-1.modelarts-maas.com',
  }
  async function render(provider: string, value: string) {
    await act(async () =>
      root.render(
        <ProviderRegionField
          provider={provider}
          value={value}
          urls={urls}
          onChange={onChange}
        />,
      ),
    )
  }
  try {
    await render('HuaweiCloud', '')
    const trigger = host.querySelector<HTMLElement>('#model-instance-region')!
    expect(trigger.textContent).toContain('cn-southwest-2')
    expect(
      host.querySelector('#' + trigger.getAttribute('aria-describedby'))
        ?.textContent,
    ).toContain(urls['cn-southwest-2'])
    await render('HuaweiCloud', 'ap-southeast-1')
    expect(host.textContent).toContain(urls['ap-southeast-1'])
    expect(host.textContent).not.toContain(urls['cn-southwest-2'])
    for (const region of [
      '',
      'default',
      'default-backup',
      'intl',
      'intl-backup',
    ] as const) {
      await render('Tencent Hunyuan', region)
      const select = host.querySelector<HTMLElement>('[role=combobox]')!
      const hint = host.querySelector(
        '#' + select.getAttribute('aria-describedby'),
      )
      expect(select.textContent?.trim()).toBeTruthy()
      expect(hint?.querySelector('span')?.textContent).toBe(
        urls[region || 'default'],
      )
    }
    await render('Tongyi-Qianwen', 'cn')
    expect(host.querySelector('[role=combobox]')).not.toBeNull()
    await render('Qiniu', 'private')
    expect(host.querySelector('input')?.value).toBe('private')
    expect(onChange).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})

it('leaves the Hunyuan endpoint regional by default and accepts an explicit private endpoint', () => {
  const provider = 'Tencent Hunyuan'
  const draft = createProviderDraft(
    provider,
    undefined,
    'https://tokenhub.tencentmaas.com/v1',
  )
  expect(draft.baseUrl).toBe('')
  expect(getProviderFields(provider, draft)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'baseUrl', required: false }),
    ]),
  )
  for (const baseUrl of ['', 'http://127.0.0.1:8123/edge/v1']) {
    const form = buildProviderFormCandidate(
      provider,
      { ...draft, apiKey: 'synthetic', baseUrl },
      false,
      true,
    )
    if (!form.ok) throw new Error(form.error)
    for (const region of ['default', 'default-backup', 'intl', 'intl-backup']) {
      const candidate = buildConnectionCandidate(
        provider,
        form.apiKey,
        form.baseUrl,
        form.fields,
        region,
      )
      expect(candidate).toMatchObject({ base_url: baseUrl, region })
    }
  }
})

it('maps StepFun China and international choices to the same region used for verification and save', async () => {
  const host = document.createElement('section')
  document.body.append(host)
  const root = createRoot(host)
  const urls = {
    china: 'https://api.stepfun.com/v1',
    default: 'https://api.stepfun.ai/v1',
  }
  const draft = createProviderDraft('StepFun', undefined, urls.default)
  expect(draft.baseUrl).toBe('')
  expect(getProviderFields('StepFun', draft)).toContainEqual(
    expect.objectContaining({ name: 'baseUrl', required: false }),
  )
  try {
    for (const value of ['', 'default', 'china'] as const) {
      const selected = value || 'china'
      await act(async () =>
        root.render(
          <ProviderRegionField
            provider="StepFun"
            value={value}
            urls={urls}
            onChange={vi.fn()}
          />,
        ),
      )
      const trigger = host.querySelector('[role=combobox]')!
      expect(trigger.textContent?.trim()).toBeTruthy()
      expect(
        host.querySelector('#' + trigger.getAttribute('aria-describedby'))
          ?.textContent,
      ).toContain(urls[selected])
      for (const endpoint of [
        '',
        urls[selected],
        'https://private.invalid/proxy/v1',
      ]) {
        expect(
          buildConnectionCandidate('StepFun', 'local', endpoint, {}, value),
        ).toMatchObject({ region: selected, base_url: endpoint })
      }
      expect(() =>
        buildConnectionCandidate(
          'StepFun',
          'local',
          urls[selected === 'china' ? 'default' : 'china'],
          {},
          value,
        ),
      ).toThrow('region-url-conflict')
    }
    expect(() =>
      buildConnectionCandidate('StepFun', 'local', '', {}, 'invalid'),
    ).toThrow('invalid-region')
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})

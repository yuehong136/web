import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import '@/locales/i18n'
import { ProviderRegionField } from '../provider-region-field'

Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
it('shows the effective Huawei endpoint, switches regions and keeps other providers independent', async () => {
  const host = document.createElement('section')
  document.body.append(host)
  const root = createRoot(host)
  const onChange = vi.fn()
  const urls = {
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

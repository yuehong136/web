import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { Representation } from '../representation'

const graph = {
  entities: [
    { name: 'Entry', type: 'title' },
    { name: '130', type: 'fact', source_chunk_ids: ['only'] },
    { name: 'Growth', type: 'conclusion' },
    { name: 'Legacy' },
    { name: 'Context', type: 'custom-field' },
    { name: 'No badge', type: '   ' },
  ],
  relations: [
    { from: 'Entry', to: '130', type: 'include' },
    { from: 'Entry', to: 'Growth', type: 'include' },
  ],
}

it('labels PageIndex entries, retaining the exact selected evidence across locale changes', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const render = (kind: string) =>
    act(async () =>
      root.render(
        <Representation
          kind={kind}
          graph={graph}
          details={(node) => (
            <output>{node.source_chunk_ids?.join(',')}</output>
          )}
        />,
      ),
    )
  try {
    await setProductLanguage('en-US')
    await render('page_index')
    const entries = () => [...host.querySelectorAll('ol button')]
    const types = () =>
      entries().map((el) => el.querySelector('span')?.textContent)
    expect(types()).toEqual([
      'Heading',
      'Fact',
      'Conclusion',
      undefined,
      'custom-field',
      undefined,
    ])
    await act(async () => (entries()[1] as HTMLButtonElement).click())
    expect(host.querySelector('output')?.textContent).toBe('only')
    expect(entries()[1].getAttribute('aria-pressed')).toBe('true')
    for (const [language, labels] of [
      ['zh-CN', ['标题', '事实', '结论']],
      ['ko-KR', ['제목', '사실', '결론']],
    ] as const) {
      await act(async () => {
        await setProductLanguage(language)
      })
      expect(types().slice(0, 3)).toEqual(labels)
      expect(host.querySelector('output')?.textContent).toBe('only')
      expect(entries()[4].textContent).toContain('custom-field')
    }
    await render('tree')
    expect(entries().map((el) => el.textContent)).toEqual(
      graph.entities.map((node) => node.name),
    )
    await render('timeline')
    expect(entries().map((el) => el.textContent)).toEqual(
      graph.entities.map((node) => node.name),
    )
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
    await setProductLanguage('en-US')
  }
})

import { act } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { mineruLanguageOptions } from '@/components/forms/parser-field-scope'
import {
  searchLanguageOptions,
  agentLanguageOptions,
} from '@/constants/retrieval-languages'
import { setProductLanguage } from '@/locales/i18n'
import { CrossLanguageSection } from '@/pages/knowledge/search-workbench/config-panel/cross-language-section'
import { useLanguageOptions } from '../use-language-options'

const view = createReactHarness()

afterEach(async () => {
  await view.cleanup()
  await setProductLanguage('en-US')
})

function LanguageList({
  documentScope,
  saved,
}: {
  documentScope: boolean
  saved?: string
}) {
  const parser = useLanguageOptions(mineruLanguageOptions(documentScope), saved)
  const search = useLanguageOptions(searchLanguageOptions)
  const agent = useLanguageOptions(agentLanguageOptions)
  return (
    <>
      {[parser, search, agent].map((options, index) => (
        <select key={index} data-group={index}>
          {options.map(({ label, value }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      ))}
    </>
  )
}

const rows = (group: number) =>
  [
    ...document.querySelectorAll<HTMLOptionElement>(
      `select[data-group="${group}"] option`,
    ),
  ].map(({ value, text }) => [value, text])

it('changes translated labels in place without reordering or replacing API values', async () => {
  await setProductLanguage('en-US')
  await view.render(<LanguageList documentScope={false} />)
  const initial = [0, 1, 2].map((group) => rows(group).map(([value]) => value))
  expect(initial[0]).toHaveLength(20)
  expect(initial[1]).toEqual([
    'English',
    'Chinese',
    'Spanish',
    'French',
    'German',
    'Japanese',
    'Korean',
    'Vietnamese',
    'Dutch',
    'Arabic',
    'Turkish',
  ])
  expect(initial[2]).toEqual([
    'Chinese',
    'English',
    'Japanese',
    'Korean',
    'French',
    'German',
    'Spanish',
    'Dutch',
  ])
  await act(async () => {
    await setProductLanguage('zh-CN')
  })
  expect(rows(0)).toContainEqual(['Traditional Chinese', '繁体中文'])
  expect(rows(0)).toContainEqual(['Portuguese BR', '巴西葡萄牙语'])
  expect(rows(1)).toContainEqual(['Arabic', '阿拉伯语'])
  expect(rows(2)).toContainEqual(['Dutch', '荷兰语'])
  for (const group of [0, 1, 2]) {
    expect(rows(group).map(([value]) => value)).toEqual(initial[group])
    expect(rows(group).every(([value, text]) => text && text !== value)).toBe(
      true,
    )
  }
  await act(async () => {
    await setProductLanguage('ko-KR')
  })
  expect(rows(2)).toContainEqual(['Dutch', '네덜란드어'])
})

it('keeps document-only choices and displays a saved custom parser language once', async () => {
  await setProductLanguage('zh-CN')
  await view.render(<LanguageList documentScope saved="Local variant" />)
  expect(rows(0)).toHaveLength(23)
  expect(rows(0)[0]).toEqual(['Local variant', 'Local variant'])
  expect(rows(0).slice(-2)).toEqual([
    ['Bulgarian', '保加利亚语'],
    ['Turkish', '土耳其语'],
  ])
  await view.render(<LanguageList documentScope={false} saved="Chinese" />)
  expect(rows(0)).toHaveLength(20)
  expect(rows(0).some(([value]) => value === 'Turkish')).toBe(false)
})

it('updates selected retrieval chips without changing persisted or unknown values', async () => {
  await setProductLanguage('en-US')
  const onChange = vi.fn()
  await view.render(
    <CrossLanguageSection
      selectedLanguages={['Dutch', 'Custom']}
      onChange={onChange}
    />,
  )
  expect(document.body.textContent).toContain('Dutch')
  await act(async () => {
    await setProductLanguage('zh-CN')
  })
  expect(document.body.textContent).toContain('荷兰语')
  expect(document.body.textContent).toContain('Custom')
  expect(onChange).not.toHaveBeenCalled()
})

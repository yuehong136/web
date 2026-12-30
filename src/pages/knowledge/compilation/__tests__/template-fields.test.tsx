import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CompilationTemplate } from '@/api/knowledge-compilation'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { hasInvalidFields, TemplateFields } from '../template-fields'

vi.mock('@/hooks/use-llm-request', () => ({
  useLLMGroupedOptions: () => ({ options: [], knownOptions: [] }),
}))
vi.mock('@/components/models/model-select', () => ({
  ModelSelect: () => null,
}))

const { render, cleanup } = createReactHarness()
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})

async function mount(
  template: CompilationTemplate,
  builtin?: CompilationTemplate,
) {
  const changed = vi.fn()
  function Editor() {
    const [value, setValue] = useState(template)
    return (
      <TemplateFields
        template={value}
        builtin={builtin}
        invalidName={false}
        replace={(next) => {
          changed(next)
          setValue(next)
        }}
      />
    )
  }
  await render(<Editor />)
  return changed
}
async function fill(input: HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const click = (el: HTMLElement) => act(async () => el.click())

it.each([
  ['entity', ['type', 'description', 'rule'], ['Type', 'Description', 'Rule']],
  [
    'relation',
    ['type', 'description', 'rule'],
    ['Type', 'Description', 'Rule'],
  ],
  ['claim', ['statement', 'subject'], ['Statement', 'Subject']],
  ['concept', ['definition_excerpt', 'term'], ['Definition excerpt', 'Term']],
] as const)(
  'keeps the %s field order, full description and editing identity after removal',
  async (section, keys, labels) => {
    const longTitle = 'Evidence from paragraph 4. '.repeat(14).trim()
    const row = (title: string) =>
      Object.fromEntries(
        keys.map((key, index) => [key, [title, 'Secondary', 'Rules'][index]]),
      )
    const fields = [row('First'), row(longTitle)]
    const config = {
      [section]: { fields, description: 'Unchanged' },
      global_rules: 'Other rules',
    }
    const template = { id: 'stored', kind: 'wiki', config }
    const changed = await mount(template, template)
    const detail = document.querySelector('details')!
    await click(detail.querySelector('summary')!)
    const [first, last] = detail.querySelectorAll('fieldset')
    expect(
      Array.from(
        last.querySelectorAll('label'),
        (label) => label.firstChild?.textContent,
      ),
    ).toEqual(labels)
    expect(last.querySelector('legend [title]')?.getAttribute('title')).toBe(
      longTitle,
    )
    expect(last.querySelector('p')?.textContent).toBe('Secondary')
    expect(detail.querySelector('[role=combobox]')).toBeNull()
    await click(first.querySelector('button')!)
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(last.querySelector('textarea')),
    )
    expect(detail.querySelector('fieldset')).toBe(last)
    expect(detail.querySelector('[role=combobox]')).not.toBeNull()
    const [title, secondary] = last.querySelectorAll('textarea')
    await fill(title, '')
    expect(last.querySelector('legend')?.textContent).toContain(labels[0])
    expect(hasInvalidFields(changed.mock.lastCall![0])).toBe(true)
    await fill(title, 'New title')
    await fill(secondary, 'New description')
    expect(last.querySelector('legend')?.textContent).toContain('New title')
    expect(last.querySelector('p')?.textContent).toBe('New description')
    expect(changed.mock.lastCall![0].config).toEqual({
      ...config,
      [section]: {
        description: 'Unchanged',
        fields: [{ ...row('New title'), [keys[1]]: 'New description' }],
      },
    })
    expect(fields[1][keys[0]]).toBe(longTitle)
    expect(hasInvalidFields(changed.mock.lastCall![0])).toBe(false)
    await click(
      [...detail.querySelectorAll('button')].find(
        (element) => element.textContent === 'Add field',
      )!,
    )
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        detail.querySelector('fieldset:last-of-type textarea'),
      ),
    )
    expect(
      Object.keys(changed.mock.lastCall![0].config[section].fields[1]),
    ).toEqual(keys)
    expect(hasInvalidFields(changed.mock.lastCall![0])).toBe(true)
  },
)

it.each(['knowledge_graph', 'mind_map', 'page_index', 'timeline'])(
  'preserves custom %s rules while the switch is off',
  async (kind) => {
    const config = {
      rechunk_rules: 'Default grouping',
      global_rules: 'Extraction',
    }
    const changed = await mount({ kind, id: 'test', config })
    const toggle = document.querySelector<HTMLElement>('[role=switch]')!
    const rules = () =>
      document.getElementById(
        toggle.getAttribute('aria-controls') ?? '',
      ) as HTMLTextAreaElement | null
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(rules()).toBeNull()
    await click(toggle)
    expect(rules()?.value).toBe(config.rechunk_rules)
    const custom = 'Paragraph rules\n\nDo not rewrite.'
    await fill(rules()!, custom)
    await click(toggle)
    expect(changed.mock.lastCall![0].config).toEqual({
      ...config,
      rechunk: false,
      rechunk_rules: custom,
    })
    expect(rules()).toBeNull()
    await click(toggle)
    expect(rules()?.value).toBe(custom)
    await fill(rules()!, '')
    expect(changed.mock.lastCall![0].config).toEqual({
      ...config,
      rechunk: true,
      rechunk_rules: '',
    })
  },
)
it.each(['', 'empty', 'wiki', 'tree', 'session_graph', 'session_essence'])(
  'omits the semantic switch for %s',
  async (kind) => {
    const config = kind === 'tree' ? { raptor: { rechunk: true } } : {}
    await mount({ kind, id: 'test', config })
    expect(document.querySelector('[role=switch]')).toBeNull()
    if (kind === 'tree')
      expect(
        document.querySelector('[role=checkbox]')?.getAttribute('aria-checked'),
      ).toBe('true')
  },
)

it('keeps the summary controls independent and exposes precise limits', async () => {
  const changed = await mount({
    kind: 'tree',
    id: 'tree',
    config: {
      raptor: {
        clustering_threshold: 0,
        clustering_ratio: 1,
        max_token: 2048,
        rechunk: true,
      },
    },
  })
  const ratio = document.querySelector<HTMLInputElement>(
    'input[id$="-clustering_ratio"]',
  )!
  expect(ratio.value).toBe('1')
  const budget = document.querySelector<HTMLInputElement>(
    'input[id$="-tokens"]',
  )!
  expect([budget.min, budget.max, budget.value]).toEqual([
    '512',
    '2048',
    '2048',
  ])
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(ratio, '0.125')
    ratio.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(changed.mock.lastCall![0].config.raptor).toEqual({
    clustering_threshold: 0,
    clustering_ratio: 0.125,
    max_token: 2048,
    rechunk: true,
  })
})

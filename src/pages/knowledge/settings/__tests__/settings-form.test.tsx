// @vitest-environment jsdom
import { act, useLayoutEffect, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type UseFormReturn } from 'react-hook-form'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { knowledgeAPI } from '@/api/knowledge'
import { llmAPI } from '@/api/llm'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { Form } from '@/components/ui/form'
import { toast } from '@/lib/toast'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { DocumentParserType } from '@/types/document-parser'
import {
  createKnowledgeSettingsFormSchema,
  getDefaultFormValues,
  type KnowledgeSettingsFormData,
  DefaultRaptorPrompt,
} from '@/types/knowledge-form'
import { ChunkMethodForm } from '../ChunkMethodForm'
import { GeneralForm } from '../GeneralForm'
import {
  buildKnowledgeSettingsFormValues,
  buildKnowledgeSettingsUpdate,
  type KnowledgeBaseWithPipeline,
  hasChunkingChanges,
  hasSettingsChanges,
} from '../knowledge-settings-form-values'
import { ParserPicker } from '../parser-picker'
import { RetrievalForm } from '../retrieval-form'
import { SettingsLayout, SettingsSection } from '../settings-layout'

const view = createReactHarness()
const saved = vi.fn()
let form: UseFormReturn
let client: QueryClient

type Config = Record<string, unknown>
function Harness({
  config = {},
  parser = 'naive',
  children,
}: {
  config?: Config
  parser?: string
  children: ReactNode
}) {
  const defaults = getDefaultFormValues() as KnowledgeSettingsFormData
  const settings = useForm({
    resolver: zodResolver(createKnowledgeSettingsFormSchema(i18n.t)) as never,
    defaultValues: {
      ...defaults,
      name: 'Docs',
      embd_id: 'embedding@Builtin',
      parser_id: parser,
      parser_config: { ...defaults.parser_config, ...config },
    } as Config,
  })
  useLayoutEffect(() => {
    form = settings
  }, [settings])
  return (
    <QueryClientProvider client={client}>
      <Form {...settings}>
        <form onSubmit={settings.handleSubmit(saved)}>{children}</form>
      </Form>
    </QueryClientProvider>
  )
}
const render = (
  children: ReactNode,
  props: Partial<{ config: Config; parser: string }> = {},
) => view.render(<Harness {...props}>{children}</Harness>)

const row = () =>
  document.querySelector<HTMLButtonElement>(
    '[data-advanced-options] > [data-slot="collapsible-trigger"]',
  )!
const summary = () =>
  document.getElementById(row().getAttribute('aria-describedby')!)!.textContent
const isOpen = () => row().getAttribute('aria-expanded') === 'true'
const labelled = (text: string) =>
  [...document.querySelectorAll('label')].find((label) =>
    label.textContent!.replace(/^\*/, '').startsWith(text),
  )!
const click = (element: Element) =>
  act(async () => (element as HTMLElement).click())
const numberOf = (label: string) =>
  labelled(label).parentElement!.querySelector<HTMLInputElement>(
    'input[type="number"]',
  )!
const submit = () =>
  act(async () => {
    document.querySelector('form')!.requestSubmit()
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.spyOn(llmAPI, 'getMyLLMs').mockResolvedValue({})
  saved.mockReset()
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

it('keeps rare options closed, and names those that differ from the default', async () => {
  await render(<ChunkMethodForm />)
  expect(isOpen()).toBe(false)
  expect(summary()).toBe('All at their defaults')

  await act(async () => {
    form.setValue('parser_config.overlapped_percent', 0.2)
    form.setValue('parser_config.auto_keywords', 3)
    form.setValue('parser_config.html4excel', true)
  })
  expect(summary()).toBe(
    '3 differ from the default: Overlap percentage 20%, Convert table to HTML, Auto keyword extraction 3',
  )
  // The main options are in plain sight, so the row does not speak of them.
  await act(async () => form.setValue('parser_config.chunk_token_num', 300))
  expect(summary()).toContain('3 differ')
})

it('mentions an option only while the switch it belongs to is on', async () => {
  await render(<ChunkMethodForm />, {
    config: { enable_children: true, children_delimiter: '\n\t' },
  })
  expect(summary()).toContain('Child delimiter \\n\\t')
  await act(async () => form.setValue('parser_config.enable_children', false))
  expect(summary()).toBe('All at their defaults')
})

it('loses no value to a closed row or another method', async () => {
  await render(<ChunkMethodForm />, {
    config: { overlapped_percent: 0.2, auto_questions: 4 },
  })
  await click(row())
  expect(isOpen()).toBe(true)
  expect(numberOf('Overlap percentage').value).toBe('20')
  await click(row())
  expect(isOpen()).toBe(false)
  await act(async () => form.setValue('parser_id', 'qa'))
  await act(async () => form.setValue('parser_id', 'naive'))
  await submit()
  expect(saved.mock.calls[0][0].parser_config).toMatchObject({
    overlapped_percent: 0.2,
    auto_questions: 4,
  })
})

it('opens for a value that keeps the settings from being saved', async () => {
  await render(<ChunkMethodForm />, { config: { overlapped_percent: 0.45 } })
  await submit()
  expect(saved).not.toHaveBeenCalled()
  expect(isOpen()).toBe(true)
})

it('opens and moves to a field that validation refuses', async () => {
  await render(<ChunkMethodForm />, { config: { overlapped_percent: 0.45 } })
  // Without the browser's own check, which comes first where it knows better.
  document.querySelector('form')!.noValidate = true
  await submit()
  expect(saved).not.toHaveBeenCalled()
  expect(isOpen()).toBe(true)
  expect(document.activeElement).toBe(numberOf('Overlap percentage'))
})

it('clears the description on the server when the reader empties it', async () => {
  const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ id: 'base' })
  const values = {
    ...getDefaultFormValues(),
    name: 'Docs',
    description: ' ',
  } as KnowledgeSettingsFormData
  await knowledgeAPI.knowledgeBase.update(
    buildKnowledgeSettingsUpdate('base', values),
  )
  // The API keeps the text of a field that is left out.
  expect(put.mock.calls[0][1]).toMatchObject({ description: '' })
})

it('takes the prompt of the service and of the app for the default', async () => {
  const retrieval = (
    <RetrievalForm
      models={
        {
          myLLMs: {},
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as never
      }
    />
  )
  await render(retrieval, {
    config: {
      raptor: {
        use_raptor: true,
        scope: 'file',
        prompt: DefaultRaptorPrompt,
        max_token: 512,
        clustering_threshold: 0.3,
        clustering_ratio: 0.5,
      },
    },
  })
  expect(summary()).toBe('All at their defaults')
  await act(async () => {
    form.setValue('parser_config.raptor.clustering_threshold', 0)
    form.setValue('parser_config.raptor.clustering_ratio', 1)
  })
  expect(summary()).toContain('RAPTOR Split percentile')
  expect(summary()).toContain('RAPTOR Group ratio limit')
  await act(async () => {
    form.setValue('parser_config.raptor.clustering_threshold', 0.3)
    form.setValue('parser_config.raptor.clustering_ratio', 0.5)
    form.setValue('parser_config.raptor.prompt', 'Shorter.')
    form.setValue('parser_config.raptor.scope', 'dataset')
  })
  expect(summary()).toBe(
    '2 differ from the default: RAPTOR Generation scope Entire knowledge base, RAPTOR Prompt',
  )
  // The scope also applies to single documents, whatever this switch says.
  await act(async () => form.setValue('parser_config.raptor.use_raptor', false))
  expect(summary()).toContain('RAPTOR Generation scope')
  expect(summary()).not.toContain('RAPTOR Prompt')
})

it('keeps the number next to its label, as the backend acceptance reads it', async () => {
  await render(<ChunkMethodForm />)
  const labels = [...document.querySelectorAll('label')].filter((label) =>
    label.textContent!.includes('Recommended chunk size'),
  )
  expect(labels).toHaveLength(1)
  expect(
    labels[0].parentElement!.querySelector('input[type="number"]'),
  ).not.toBeNull()
  expect(labels[0].closest('[data-advanced-options]')).toBeNull()
})

/** What the workspace offers, in the order the service has by itself. */
const offer = (
  changes: Partial<Parameters<typeof ParserPicker>[0]['parsers']> = {},
): Parameters<typeof ParserPicker>[0]['parsers'] => {
  const options =
    changes.options ??
    Object.values(DocumentParserType).map((value) => ({
      value,
      label: i18n.t(`knowledge.documents.parserNames.${value}`),
      disabled: false,
    }))
  return {
    tenantId: 'tenant',
    runtimeReady: true,
    loading: false,
    failed: false,
    available: (id) =>
      options.some(({ value, disabled }) => value === id && !disabled),
    retry: vi.fn(),
    ...changes,
    options,
  }
}
const cards = () => [
  ...document.querySelectorAll<HTMLElement>('.parser-card [role="radio"]'),
]
const nameOf = (element: Element, attribute = 'aria-labelledby') =>
  element
    .getAttribute(attribute)!
    .split(' ')
    .map((id) => document.getElementById(id)!.textContent)
    .join(' ')

it('offers every chunk method by its documents, with the name of the method', async () => {
  await render(<ParserPicker parsers={offer()} />)
  // Older rows can have a retired method. Even if the workspace still
  // offers one, it must not be a choice for a new configuration.
  const available = cards().map((card) => card.getAttribute('value'))
  expect(available).toEqual([
    'naive',
    'paper',
    'presentation',
    'table',
    'qa',
    'book',
    'manual',
    'laws',
    'resume',
    'picture',
    'audio',
    'email',
    'one',
  ])
  expect(available).not.toContain('tag')
  expect(available).not.toContain('knowledge_graph')
  const qa = cards().find((card) => card.getAttribute('value') === 'qa')!
  expect(nameOf(qa)).toBe('Question pairs Q&A')
  expect(nameOf(qa, 'aria-describedby')).toBe(
    'One chunk per question and its answer',
  )
  await click(qa)
  expect(form.getValues('parser_id')).toBe('qa')
  expect(qa.getAttribute('aria-checked')).toBe('true')
})

it('keeps and names a method it has no card for', async () => {
  await render(<ParserPicker parsers={offer()} />, {
    parser: 'retired-method',
  })
  expect(
    cards().some((card) => card.getAttribute('aria-checked') === 'true'),
  ).toBe(false)
  expect(document.body.textContent).toContain('retired-method')
  await submit()
  expect(form.getValues('parser_id')).toBe('retired-method')
})

it('offers what the workspace does, in its order and by its names', async () => {
  const option = (value: DocumentParserType, label: string, disabled = false) =>
    ({ value, label, disabled }) as const
  await render(
    <ParserPicker
      parsers={offer({
        options: [
          option(DocumentParserType.Qa, 'House Q&A'),
          option(DocumentParserType.Naive, 'General'),
          option(DocumentParserType.Audio, 'Audio', true),
        ],
      })}
    />,
  )
  expect(cards().map((card) => card.getAttribute('value'))).toEqual([
    'qa',
    'naive',
    'audio',
  ])
  expect(nameOf(cards()[0])).toBe('Question pairs House Q&A')
  // The engine cannot run it at the moment.
  await click(cards()[2])
  expect(form.getValues('parser_id')).toBe('naive')
})

it('keeps the choice when the methods cannot be read, and asks for them again', async () => {
  const retry = vi.fn()
  await render(
    <ParserPicker parsers={offer({ options: [], failed: true, retry })} />,
    { parser: 'qa' },
  )
  expect(cards().map((card) => card.getAttribute('value'))).toEqual(['qa'])
  expect(cards()[0].getAttribute('aria-checked')).toBe('true')
  const alert = document.querySelector('[role="alert"]')!
  await click(alert.querySelector('button')!)
  expect(retry).toHaveBeenCalledOnce()
  expect(form.getValues('parser_id')).toBe('qa')
})

it('follows the scroll in its index, and leads to a section', async () => {
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  await view.render(
    <SettingsLayout>
      {(['basic', 'parsing', 'retrieval'] as const).map((name) => (
        <SettingsSection key={name} name={name}>
          {name}
        </SettingsSection>
      ))}
    </SettingsLayout>,
  )
  const root = document.querySelector<HTMLElement>('[data-scroll-root]')!
  const tops = { basic: 0, parsing: 500, retrieval: 1500 }
  let scrolled = 0
  Object.defineProperties(root, {
    clientHeight: { value: 600 },
    scrollHeight: { value: 1900 },
    scrollTop: { get: () => scrolled },
  })
  for (const [name, top] of Object.entries(tops))
    document.querySelector(
      `[data-settings-section="${name}"]`,
    )!.getBoundingClientRect = () => ({ top: top - scrolled }) as DOMRect
  const current = () =>
    document.querySelector('.settings-index [aria-current]')!.textContent
  const scrollTo = (top: number) =>
    act(async () => {
      scrolled = top
      root.dispatchEvent(new Event('scroll'))
    })

  expect(current()).toBe('Basics')
  await scrollTo(400)
  expect(current()).toBe('Parsing')
  // Too short to reach the top, the last section is read at the end.
  await scrollTo(1300)
  expect(current()).toBe('Retrieval')
  await scrollTo(0)
  expect(current()).toBe('Basics')

  await click([...document.querySelectorAll('.settings-index button')].at(-1)!)
  expect(scrollIntoView.mock.contexts[0]).toBe(
    document.querySelector('[data-settings-section="retrieval"]'),
  )
  expect(document.activeElement?.textContent).toBe('Retrieval')
})

it('takes only the pictures a knowledge base can be saved with', async () => {
  // Any other type would fail the save of the whole page.
  const error = vi.spyOn(toast, 'error').mockImplementation(() => 1)
  await render(<GeneralForm />)
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  expect(input.accept).toBe('image/png,image/jpeg')
  const choose = async (type: string) => {
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['x'], 'logo', { type })],
    })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }
  await choose('image/webp')
  expect(form.getValues('avatar')).toBeFalsy()
  expect(error).toHaveBeenCalledExactlyOnceWith(
    'JPG or PNG, ideally 128 × 128 px',
  )
  await choose('image/png')
  expect(form.getValues('avatar')).toMatch(/^data:image\/png;base64,/)
})

it.each([1, 2] as const)(
  'does not take a tag set for a change of chunking, parse type %s',
  (parseType) => {
    // The service reads it from the knowledge base, not from the document.
    const defaults = getDefaultFormValues() as KnowledgeSettingsFormData
    const stored = { ...defaults, name: 'Docs', parseType, embd_id: 'e' }
    const tagged = {
      ...stored,
      parser_config: { ...stored.parser_config!, tag_kb_ids: ['tags'] },
    }
    expect(hasSettingsChanges(tagged, stored)).toBe(true)
    expect(hasChunkingChanges(tagged, stored)).toBe(false)
  },
)

it('hydrates flat or nested child settings and sends a consistent disabled patch', async () => {
  const fromSaved = (config: Config) =>
    buildKnowledgeSettingsFormValues(
      {
        name: 'Docs',
        parser_id: 'naive',
        embd_id: 'embedding@Builtin',
        parser_config: config,
      } as KnowledgeBaseWithPipeline,
      (id) => id,
    )
  const active = { enable_children: true, children_delimiter: '。\n' }
  for (const config of [
    active,
    { ...active, parent_child: {} },
    { parent_child: { use_parent_child: true, children_delimiter: '。\n' } },
  ]) {
    const data = fromSaved(config)
    expect(data.parser_config).toMatchObject(active)
    expect(
      buildKnowledgeSettingsUpdate('id', data).parser_config,
    ).toMatchObject({
      ...active,
      parent_child: { use_parent_child: true, children_delimiter: '。\n' },
    })
  }
  await render(<ChunkMethodForm />, { config: active })
  await act(async () => form.setValue('parser_config.enable_children', false))
  await submit()
  const patch = buildKnowledgeSettingsUpdate(
    'id',
    saved.mock.calls[0][0],
  ).parser_config
  expect(patch).toMatchObject({
    enable_children: false,
    children_delimiter: '',
  })
  expect(patch?.parent_child).toEqual({ use_parent_child: false })
  const reopened = fromSaved({ ...patch, parent_child: {} } as Config)
  expect(reopened.parser_config).toMatchObject({
    enable_children: false,
    children_delimiter: '\n',
  })
})

it('previews the current delimiters without changing stored escapes, order or repeats', async () => {
  const delimiter = '\n`##`;`##`'
  await render(<ChunkMethodForm />, {
    config: { delimiter, enable_children: true, children_delimiter: '\r\n\t ' },
  })
  await click(row())
  const previews = () =>
    [
      ...document.querySelectorAll('output[aria-label="Delimiter preview"]'),
    ].map((preview) =>
      [...preview.querySelectorAll('code')].map((chip) => chip.textContent),
    )
  expect(previews()).toEqual([
    ['##', '↵', ';'],
    ['↵', '⇥', '␣'],
  ])
  const input = labelled('Text segmentation delimiter')
    .control as HTMLInputElement
  expect(input.value).toBe('\\n`##`;`##`')
  const child = labelled('Child delimiter').control as HTMLInputElement
  expect(child.value).toBe('\\r\\n\\t ')
  for (const field of [input, labelled('Child delimiter').control]) {
    expect(field?.getAttribute('aria-required')).toBe('true')
    await act(async () => (field as HTMLInputElement).focus())
    expect(document.activeElement).toBe(field)
  }
  await act(async () => form.setValue('parser_config.delimiter', ''))
  expect(document.body.textContent).toContain('No delimiters entered.')
  await act(async () => form.setValue('parser_config.delimiter', delimiter))
  await submit()
  expect(
    buildKnowledgeSettingsUpdate('id', saved.mock.calls[0][0]).parser_config,
  ).toMatchObject({
    delimiter,
    parent_child: { use_parent_child: true, children_delimiter: '\r\n\t ' },
  })
  await act(async () => form.setValue('parser_config.enable_children', false))
  expect(previews()).toEqual([['##', '↵', ';']])
})

it('keeps the extraction ranges and labelled controls when help opens', async () => {
  await render(<ChunkMethodForm />)
  await click(row())
  for (const [name, max] of [
    ['Auto keyword extraction', '30'],
    ['Auto question extraction', '10'],
  ] as const) {
    const label = labelled(name)
    const field = numberOf(name)
    expect(label.control).toBe(field)
    expect(field.min).toBe('0')
    expect(field.max).toBe(max)
    const help = label.parentElement!.querySelector<HTMLButtonElement>(
      'button[aria-expanded]',
    )!
    await click(help)
    expect(help.getAttribute('aria-expanded')).toBe('true')
    expect(numberOf(name)).toBe(field)
    expect(field.value).toBe('0')
  }
})

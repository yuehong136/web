// @vitest-environment jsdom
import * as React from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Toaster } from 'sonner'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APIError } from '@/api/client'
import { toast } from '@/lib/toast'
import { useCreateKnowledge } from '@/pages/knowledge/create/use-create-knowledge'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { useQuickEdit } from '@/pages/knowledge/list/use-quick-edit'
import type { KnowledgeBase } from '@/types/api'

const createKnowledge = vi.hoisted(() => vi.fn())
const defaults = vi.hoisted(() => ({
  builtinEmbedding: undefined as string | undefined,
  isError: false,
  isLoading: false,
  tenantInfo: null as {
    tenant_id: string
    embd_id: string
    llm_id?: string
  } | null,
}))
vi.mock('@/hooks/use-builtin-parsers', () => ({
  useBuiltinParsers: () => ({
    runtimeReady: true,
    available: (id: string) => ['naive', 'qa'].includes(id),
  }),
}))
vi.mock('@/hooks/use-default-model-request', () => ({
  useDefaultModelRequest: () => defaults,
}))
const updateKnowledge = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-knowledge-request', () => ({
  useCreateKnowledge: () => ({ createKnowledge }),
  useUpdateKnowledge: () => ({ updateKnowledge }),
}))
const startUploads = vi.hoisted(() => vi.fn())
vi.mock('@/pages/knowledge/uploads/upload-store', () => ({ startUploads }))
const nameRefused = vi.fn()
let root: Root
let container: HTMLDivElement
let form: ReturnType<typeof useCreateKnowledge>
const created = vi.fn()
const Probe = () => {
  const current = useCreateKnowledge({
    onCreated: created,
    onNameRefused: nameRefused,
  })
  React.useEffect(() => {
    form = current
  }, [current])
  return (
    <>
      <output>{current.formData.name}</output>
      <p>{current.nameError}</p>
      <Toaster />
    </>
  )
}
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  defaults.isError = false
  defaults.isLoading = false
  defaults.tenantInfo = null
  createKnowledge.mockReset()
  created.mockReset()
  startUploads.mockReset()
  nameRefused.mockReset()
  await i18n.changeLanguage('en-US')
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root.render(<Probe />))
})
afterEach(async () => {
  await act(async () => {
    toast.dismiss()
    await flush()
    root.unmount()
  })
  container.remove()
})
const fill = async () => {
  await act(async () => {
    form.handleNameChange('my_knowledge')
    form.handleModelSelect('embedding-model')
  })
}

it('shows successful creation immediately as a toast and runs the success callback', async () => {
  createKnowledge.mockResolvedValue({
    kb_id: 'created-id',
    name: 'my_knowledge (1)',
  })
  await fill()
  await act(async () => {
    await form.submit()
    await flush()
  })
  expect(
    container.querySelector('[data-sonner-toast][data-type="success"]'),
  ).toBeTruthy()
  expect(container.textContent).toContain('my_knowledge (1)')
  expect(created).toHaveBeenCalledExactlyOnceWith('created-id')
  expect(form.formData.name).toBe('')
})

it('submits the chosen catalog method and blocks unavailable drafts', async () => {
  createKnowledge.mockResolvedValue({ kb_id: 'created-id' })
  await fill()
  expect(form.formData.parser_id).toBe('naive')
  await act(async () => form.updateField('parser_id', 'knowledge_graph'))
  expect(form.canSubmit).toBe(false)
  await act(async () => form.submit())
  expect(createKnowledge).not.toHaveBeenCalled()
  await act(async () => form.updateField('parser_id', 'qa'))
  await act(async () => form.submit())
  expect(createKnowledge).toHaveBeenCalledWith(
    expect.objectContaining({ parser_id: 'qa' }),
  )
  expect(form.formData.parser_id).toBe('naive')
})

it('preserves the draft and renders a safe error toast when creation fails', async () => {
  createKnowledge.mockRejectedValue(
    new Error('private upstream response and credential'),
  )
  await fill()
  await act(async () => {
    await form.submit()
    await flush()
  })
  expect(
    container.querySelector('[data-sonner-toast][data-type="error"]'),
  ).toBeTruthy()
  expect(document.body.textContent).not.toContain('private upstream')
  expect(form.formData.name).toBe('my_knowledge')
  expect(created).not.toHaveBeenCalled()
})

it('keeps validation errors next to the draft and never submits invalid input', async () => {
  await act(async () => {
    await form.submit()
    await flush()
  })
  expect(createKnowledge).not.toHaveBeenCalled()
  expect(container.querySelector('p')?.textContent).toBeTruthy()
  expect(
    container.querySelector('[data-sonner-toast][data-type="error"]'),
  ).toBeTruthy()
})

it('submits Chinese and spaced names, and refuses names beyond the UTF-8 byte budget', async () => {
  createKnowledge.mockResolvedValue({ kb_id: 'created-id' })
  await act(async () => {
    form.handleNameChange('  中文 knowledge 2026  ')
    form.handleModelSelect('embedding-model')
  })
  await act(async () => {
    await form.submit()
  })
  expect(createKnowledge).toHaveBeenLastCalledWith(
    expect.objectContaining({ name: '中文 knowledge 2026' }),
  )
  createKnowledge.mockClear()
  await act(async () => {
    form.handleNameChange('中'.repeat(43))
    form.handleModelSelect('embedding-model')
  })
  await act(async () => {
    await form.submit()
  })
  expect(createKnowledge).not.toHaveBeenCalled()
  expect(container.querySelector('p')?.textContent).toContain('128 UTF-8 bytes')
})

const file = (name: string) => new File(['text'], name)
const addFiles = (...names: string[]) =>
  act(async () => form.handleFilesChange([...form.files, ...names.map(file)]))

it('names a knowledge base after its first file, within the byte budget', async () => {
  await addFiles(`${'手册'.repeat(30)}.pdf`)
  // 128 bytes hold 42 characters of three bytes each, and no part of another.
  expect(form.formData.name).toBe('手册'.repeat(21))
  expect(form.namedByFile).toBe(true)
  expect(form.nameError).toBeNull()

  await act(async () => form.handleNameChange('Manuals'))
  expect(form.namedByFile).toBe(false)
  await addFiles('b.pdf')
  expect(form.formData.name).toBe('Manuals')
})

it('leaves a typed name alone when files are added', async () => {
  await act(async () => form.handleNameChange('Manuals'))
  await addFiles('Guide v1.2.pdf')
  expect(form.formData.name).toBe('Manuals')
  await act(async () => form.resetForm())
  await addFiles('Guide v1.2.pdf')
  expect(form.formData.name).toBe('Guide v1.2')
})

it('uploads the files once the knowledge base exists, and only then', async () => {
  createKnowledge.mockRejectedValueOnce(new Error('offline'))
  await act(async () => form.handleModelSelect('embedding-model'))
  await addFiles('a.pdf', 'b.md')
  const files = form.files
  await act(async () => {
    await form.submit()
  })
  expect(startUploads).not.toHaveBeenCalled()
  expect(form.files).toEqual(files)
  expect(form.formData.name).toBe('a')

  createKnowledge.mockResolvedValue({ kb_id: 'created-id' })
  await act(async () => {
    await form.submit()
  })
  expect(startUploads).toHaveBeenCalledExactlyOnceWith(
    'created-id',
    files.map((item) => ({ file: item })),
    { rejected: [] },
  )
  expect(startUploads.mock.invocationCallOrder[0]).toBeLessThan(
    created.mock.invocationCallOrder[0],
  )
  expect(form.files).toEqual([])
})

it('creates an empty knowledge base without an upload', async () => {
  createKnowledge.mockResolvedValue({ kb_id: 'created-id' })
  await fill()
  await act(async () => {
    await form.submit()
  })
  expect(created).toHaveBeenCalledExactlyOnceWith('created-id')
  expect(startUploads).not.toHaveBeenCalled()
})

it('says at the name that it is taken, in fixed words, and keeps the rest', async () => {
  createKnowledge.mockRejectedValue(
    new APIError(200, '102', "Dataset name 'private' already exists"),
  )
  await act(async () => form.handleModelSelect('embedding-model'))
  await addFiles('a.pdf')
  await act(async () => {
    await form.submit()
    await flush()
  })
  expect(form.nameError).toBe(i18n.t('knowledge.create.errors.nameExists'))
  expect(document.body.textContent).not.toContain('private')
  expect(nameRefused).toHaveBeenCalledOnce()
  expect(form.files).toHaveLength(1)
  await act(async () => form.handleNameChange('a 2'))
  expect(form.nameError).toBeNull()
})

it('drops the files with the rest of the draft when the workspace changes', async () => {
  defaults.tenantInfo = { tenant_id: 'first', embd_id: 'first@Provider' }
  await act(async () => root.render(<Probe />))
  await addFiles('secret.pdf')
  defaults.tenantInfo = { tenant_id: 'second', embd_id: 'second@Provider' }
  await act(async () => root.render(<Probe />))
  expect(form.files).toEqual([])
  expect(form.formData.name).toBe('')
  expect(form.namedByFile).toBe(false)
})

it('quick edit uses the same byte budget and preserves pipeline ownership', async () => {
  let quick: ReturnType<typeof useQuickEdit>
  const onUpdated = vi.fn()
  const Probe = () => {
    const current = useQuickEdit({
      editingKnowledgeBase: {
        id: 'kb',
        pipeline_id: 'a'.repeat(32),
      } as KnowledgeBase,
      onUpdated,
    })
    React.useEffect(() => {
      quick = current
    }, [current])
    return null
  }
  updateKnowledge.mockReset().mockResolvedValue({})
  await act(async () => root.render(<Probe />))
  await act(async () => {
    await quick.handleQuickEditSubmit({
      name: '  中文库 - 2026  ',
      description: null,
    })
  })
  expect(updateKnowledge).toHaveBeenLastCalledWith({
    kb_id: 'kb',
    name: '中文库 - 2026',
    description: null,
  })
  expect(onUpdated).toHaveBeenCalledOnce()
  updateKnowledge.mockClear()
  await act(async () => {
    await quick.handleQuickEditSubmit({
      name: '中'.repeat(43),
      description: null,
    })
  })
  expect(updateKnowledge).not.toHaveBeenCalled()
})

it('distinguishes missing model defaults from loading, disabled selections and failed reads', async () => {
  expect(form.defaultModelHint).toBeUndefined()
  defaults.tenantInfo = { tenant_id: 'owner', embd_id: '', llm_id: '' }
  defaults.isLoading = true
  await act(async () => root.render(<Probe />))
  expect(form.defaultModelHint).toBeUndefined()
  await act(async () => form.handleNameChange('Draft'))
  await act(async () => form.handleModelSelect('manual@Provider'))
  defaults.isLoading = false
  defaults.isError = true
  await act(async () => root.render(<Probe />))
  expect(form.defaultModelHint).toBe('modelDefaultsUnavailable')
  defaults.isError = false
  await act(async () => root.render(<Probe />))
  expect(form.defaultModelHint).toBe('missingBothDefaults')
  defaults.tenantInfo = { tenant_id: 'owner', embd_id: '', llm_id: 'chat' }
  await act(async () => root.render(<Probe />))
  expect(form.defaultModelHint).toBe('missingEmbeddingDefault')
  expect(form.canSubmit).toBe(true)
  defaults.tenantInfo = { tenant_id: 'owner', embd_id: 'default', llm_id: '' }
  await act(async () => root.render(<Probe />))
  expect(form.defaultModelHint).toBe('missingChatDefault')
  expect(form.canSubmit).toBe(true)
  defaults.tenantInfo = { ...defaults.tenantInfo, llm_id: 'chat' }
  await act(async () => root.render(<Probe />))
  expect(form.defaultModelHint).toBeUndefined()
  expect(form.formData).toMatchObject({
    name: 'Draft',
    embd_id: 'manual@Provider',
  })
})

it('backfills a late tenant embedding ID and submits that exact ID', async () => {
  await act(async () => form.handleNameChange('late default'))
  defaults.tenantInfo = { tenant_id: 'owner', embd_id: 'default@Provider' }
  await act(async () => root.render(<Probe />))
  expect(form.formData.embd_id).toBe('default@Provider')
  createKnowledge.mockResolvedValue({ kb_id: 'created-id' })
  await act(async () => form.submit())
  expect(createKnowledge).toHaveBeenCalledWith(
    expect.objectContaining({ embd_id: 'default@Provider' }),
  )
  expect(form.formData.name).toBe('')
  expect(form.formData.embd_id).toBe('default@Provider')
})

it('never overwrites a chosen or explicitly cleared model when defaults arrive', async () => {
  await act(async () => form.handleModelSelect('chosen@Provider'))
  defaults.tenantInfo = { tenant_id: 'owner', embd_id: 'default@Provider' }
  await act(async () => root.render(<Probe />))
  expect(form.formData.embd_id).toBe('chosen@Provider')
  await act(async () => form.handleModelSelect(null))
  defaults.tenantInfo = { ...defaults.tenantInfo, embd_id: 'new@Provider' }
  await act(async () => root.render(<Probe />))
  expect(form.formData.embd_id).toBe('')
})

it('clears a previous tenant draft and resets the model on reset or reopening', async () => {
  defaults.tenantInfo = { tenant_id: 'first', embd_id: 'first@Provider' }
  await act(async () => root.render(<Probe />))
  await fill()
  defaults.tenantInfo = { tenant_id: 'second', embd_id: 'second@Provider' }
  await act(async () => root.render(<Probe />))
  expect(form.formData.name).toBe('')
  expect(form.formData.embd_id).toBe('second@Provider')
  await fill()
  await act(async () => form.resetForm())
  expect(form.formData.embd_id).toBe('second@Provider')
  await fill()
  await act(async () => root.render(null))
  await act(async () => root.render(<Probe />))
  expect(form.formData.name).toBe('')
  expect(form.formData.embd_id).toBe('second@Provider')
})

it.each([
  ['zh-CN', 'Chinese'],
  ['en-US', 'English'],
  ['ko-KR', 'Korean'],
] as const)(
  'expects documents in the language of the product: %s',
  async (locale, language) => {
    await act(async () => {
      await setProductLanguage(locale)
      root.render(null)
    })
    await act(async () => root.render(<Probe />))
    expect(form.formData.language).toBe(language)
    await act(async () => {
      form.updateField('language', 'Dutch')
    })
    expect(form.formData.language).toBe('Dutch')
    await act(async () => {
      await setProductLanguage('en-US')
    })
  },
)

it('submits a configured TEI default verbatim and hides it when an opaque default takes over', async () => {
  const name = 'org/embed @rev'
  defaults.builtinEmbedding = name
  try {
    defaults.tenantInfo = { tenant_id: 'owner', embd_id: name + '@Builtin' }
    await act(async () => root.render(<Probe />))
    await act(async () => form.handleNameChange('TEI dataset'))
    expect(form.builtinEmbedding).toBe(name)
    createKnowledge.mockResolvedValue({ kb_id: 'created-id' })
    await act(async () => form.submit())
    expect(createKnowledge).toHaveBeenCalledWith(
      expect.objectContaining({ embd_id: name + '@Builtin' }),
    )
    defaults.tenantInfo = { tenant_id: 'owner', embd_id: 'a'.repeat(32) }
    await act(async () => root.render(<Probe />))
    expect(form.builtinEmbedding).toBeUndefined()
    expect(form.formData.embd_id).toBe('a'.repeat(32))
  } finally {
    defaults.builtinEmbedding = undefined
  }
})

it('creates with exactly one selection, discards hidden pipelines and clears the draft on account changes', async () => {
  defaults.tenantInfo = { tenant_id: 'owner', embd_id: 'embedding' }
  await act(async () => root.render(<Probe />))
  createKnowledge.mockResolvedValue({ kb_id: 'result' })
  await fill()
  await act(async () => form.updateField('parser_id', 'qa'))
  await act(async () => form.updateField('parseType', 2))
  expect(form.canSubmit).toBe(false)
  await act(async () => form.updateField('pipeline_id', 'not-a-pipeline'))
  await act(async () => form.submit())
  expect(createKnowledge).not.toHaveBeenCalled()
  const id = 'b'.repeat(32)
  await act(async () => form.updateField('pipeline_id', id))
  expect(form.canSubmit).toBe(true)
  await act(async () => form.updateField('parseType', 1))
  expect(form.formData.pipeline_id).toBe('')
  expect(form.formData.parser_id).toBe('qa')
  await act(async () => form.updateField('parseType', 2))
  expect(form.canSubmit).toBe(false)
  await act(async () => form.updateField('pipeline_id', id))
  await act(async () => form.submit())
  expect(createKnowledge.mock.calls[0][0]).toMatchObject({ pipeline_id: id })
  expect(createKnowledge.mock.calls[0][0]).not.toHaveProperty('parser_id')
  expect(form.formData.parseType).toBe(1)
  await act(async () => {
    form.updateField('parseType', 2)
    form.updateField('pipeline_id', id)
  })
  defaults.tenantInfo = { tenant_id: 'another', embd_id: 'embedding' }
  await act(async () => root.render(<Probe />))
  expect(form.formData.pipeline_id).toBe('')
  expect(form.formData.parseType).toBe(1)
})
it.each(['my_knowledge', 'MY_KNOWLEDGE'])(
  'keeps the complete draft on a duplicate %s and retries only after renaming',
  async (existing) => {
    await fill()
    await act(async () => {
      form.updateField('description', 'My report')
      form.updateField('parser_id', 'qa')
    })
    createKnowledge.mockRejectedValueOnce(
      new APIError(
        200,
        '102',
        "Dataset name '" + existing + "' already exists",
      ),
    )
    await act(async () => form.submit())
    expect(form.nameError).toBe(i18n.t('knowledge.create.errors.nameExists'))
    expect(form.canSubmit).toBe(false)
    expect(form.formData.name).toBe('my_knowledge')
    await act(async () => form.submit())
    expect(createKnowledge).toHaveBeenCalledTimes(1)
    await act(async () => form.handleNameChange('renamed'))
    expect(form.canSubmit).toBe(true)
    createKnowledge.mockResolvedValueOnce({ kb_id: 'renamed-id' })
    await act(async () => form.submit())
    expect(createKnowledge).toHaveBeenLastCalledWith({
      ...createKnowledge.mock.calls[0][0],
      name: 'renamed',
      description: 'My report',
      parser_id: 'qa',
    })
    expect(created).toHaveBeenCalledExactlyOnceWith('renamed-id')
  },
)
it.each([
  ['102', 'private service detail'],
  ['403', "Dataset name 'unrelated' already exists"],
])(
  'does not convert unrelated errors into name conflicts (%s)',
  async (code, detail) => {
    await fill()
    createKnowledge.mockRejectedValue(new APIError(400, code, detail))
    await act(async () => form.submit())
    expect(form.nameError).toBeNull()
    expect(form.canSubmit).toBe(true)
    expect(document.body.textContent).not.toContain(detail)
  },
)

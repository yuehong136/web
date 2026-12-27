import assert from 'node:assert/strict'
import test from 'node:test'
import {
  changePipelineSetting,
  pipelineSettings,
} from '../settings/pipeline-parameters'
import type { KnowledgeBase } from '@/types/api'
import { getKnowledgeNameError } from '@/lib/knowledge/name'
import {
  knowledgeSettingsFormSchema,
  parserConfigSchema,
  graphragSchema,
  DefaultRaptorPrompt,
} from '@/types/knowledge-form'
import {
  buildKnowledgeSettingsUpdate,
  hasChunkingChanges,
  hasSettingsChanges,
  buildKnowledgeSettingsFormValues,
  buildKnowledgeSettingsParserConfig,
} from '../settings/knowledge-settings-form-values'

const createKnowledgeBase = (
  parserConfig: KnowledgeBase['parser_config'],
): KnowledgeBase => ({
  id: 'kb-1',
  name: 'Docs',
  tenant_id: 'tenant-1',
  permission: 'me',
  doc_num: 0,
  token_num: 0,
  chunk_num: 0,
  parser_id: 'naive',
  embd_id: 'embedding-1',
  update_time: 0,
  parser_config: parserConfig,
})

test('only a visibility change sends the owner-only permission field', () => {
  const values = buildKnowledgeSettingsFormValues(createKnowledgeBase({}), (value) => value)
  const saved = knowledgeSettingsFormSchema.parse(values)
  const edit = buildKnowledgeSettingsUpdate('kb-1', { ...saved, name: 'New title' }, saved)
  assert.equal(Object.hasOwn(edit, 'permission'), false)
  assert.equal(buildKnowledgeSettingsUpdate('kb-1', { ...saved, permission: 'team' }, saved).permission, 'team')
})

for (const scope of ['file', 'dataset'] as const) {
  test(`RAPTOR ${scope} survives hydrate, validation, save payload and reload`, () => {
    const config = {
      raptor: {
        use_raptor: false,
        scope,
        auto_disable_for_structured_data: false,
        ext: { future: { enabled: false } },
        future_option: 7,
      },
      graphrag: { use_graphrag: false, ext: { future_graph: true } },
      metadata: [
        { key: 'author', enum: ['Alice'], restrictDefinedValues: true },
      ],
      enable_metadata: true,
      ext: { future_parser: 7 },
      future_parser_option: false,
    }
    const values = buildKnowledgeSettingsFormValues(
      createKnowledgeBase({
        ...config,
        raptor: {
          ...config.raptor,
          scope: scope === 'file' ? 'dataset' : 'file',
        },
      }),
      (value) => value,
    )
    const validated = parserConfigSchema.parse({
      ...values.parser_config,
      raptor: { ...values.parser_config?.raptor, scope },
    })
    const payload = buildKnowledgeSettingsParserConfig(validated)
    const reloaded = buildKnowledgeSettingsFormValues(
      createKnowledgeBase(JSON.parse(JSON.stringify(payload))),
      (value) => value,
    )
    assert.equal(reloaded.parser_config?.raptor?.scope, scope)
    assert.equal(reloaded.parser_config?.raptor?.use_raptor, false)
    assert.deepEqual(reloaded.parser_config?.raptor?.ext, {
      ...config.raptor.ext,
      clustering_method: 'gmm',
      tree_builder: 'raptor',
    })
    assert.equal(reloaded.parser_config?.raptor?.future_option, 7)
    assert.equal(
      reloaded.parser_config?.raptor?.auto_disable_for_structured_data,
      false,
    )
    assert.deepEqual(reloaded.parser_config?.graphrag?.ext, config.graphrag.ext)
    assert.deepEqual(reloaded.parser_config?.metadata, config.metadata)
    assert.equal(reloaded.parser_config?.enable_metadata, true)
    assert.deepEqual(reloaded.parser_config?.ext, config.ext)
    assert.equal(reloaded.parser_config?.future_parser_option, false)
  })
}

test('RAPTOR scope defaults only when absent and rejects invalid values', () => {
  assert.equal(parserConfigSchema.parse({ raptor: {} }).raptor?.scope, 'file')
  for (const scope of ['all', 'Dataset', '', null, 0]) {
    assert.equal(
      parserConfigSchema.safeParse({ raptor: { scope } }).success,
      false,
    )
  }
})

test('Pipeline hydration retains RAPTOR scope and configuration', () => {
  const values = buildKnowledgeSettingsFormValues(
    {
      ...createKnowledgeBase({
        raptor: { scope: 'dataset', use_raptor: false },
      }),
      pipeline_id: 'a'.repeat(32),
    },
    (value) => value,
  )
  assert.equal(values.parseType, 2)
  assert.equal(values.pipeline_id, 'a'.repeat(32))
  assert.equal(values.parser_config?.raptor?.scope, 'dataset')
})

test('parser config requires a positive suggested chunk size', () => {
  assert.equal(
    parserConfigSchema.safeParse({ chunk_token_num: 0 }).success,
    false,
  )
  assert.equal(
    parserConfigSchema.safeParse({ chunk_token_num: 1 }).success,
    true,
  )
})

test('knowledge settings normalize a legacy zero chunk size to one', () => {
  const values = buildKnowledgeSettingsFormValues(
    createKnowledgeBase({ chunk_token_num: 0 }),
    (value) => value,
  )

  assert.equal(values.parser_config?.chunk_token_num, 1)
})

test('knowledge settings preserve a valid chunk size', () => {
  const values = buildKnowledgeSettingsFormValues(
    createKnowledgeBase({ chunk_token_num: 256 }),
    (value) => value,
  )

  assert.equal(values.parser_config?.chunk_token_num, 256)
})

test('general settings hydrate nested parent-child values and retain edits through schema validation', () => {
  const values = buildKnowledgeSettingsFormValues(
    createKnowledgeBase({
      parent_child: { use_parent_child: true, children_delimiter: '\t' },
      enable_children: false,
      children_delimiter: 'stale',
      overlapped_percent: 0.2,
      metadata: [{ key: 'author', description: 'Author', enum: ['Alice'] }],
      raptor: { use_raptor: false },
      graphrag: { use_graphrag: false },
    }),
    (value) => value,
  )
  assert.equal(values.parser_config?.enable_children, true)
  assert.equal(values.parser_config?.children_delimiter, '\t')
  assert.equal(values.parser_config?.overlapped_percent, 0.2)
  const edited = parserConfigSchema.parse({
    ...values.parser_config,
    chunk_token_num: 321,
    children_delimiter: '\n',
    overlapped_percent: 0.15,
  })
  const payload = buildKnowledgeSettingsParserConfig(edited)
  assert.deepEqual(payload.parent_child, {
    use_parent_child: true,
    children_delimiter: '\n',
  })
  assert.equal(payload.chunk_token_num, 321)
  assert.equal(payload.overlapped_percent, 0.15)
  assert.deepEqual(payload.metadata, values.parser_config?.metadata)
  assert.equal(edited.raptor?.use_raptor, false)
  assert.equal(edited.graphrag?.use_graphrag, false)
})

test('flat legacy parent-child settings round trip and explicit disablement stays disabled on reload', () => {
  const values = buildKnowledgeSettingsFormValues(
    createKnowledgeBase({ enable_children: true, children_delimiter: ';' }),
    (value) => value,
  )
  assert.equal(values.parser_config?.enable_children, true)
  assert.equal(values.parser_config?.children_delimiter, ';')
  const disabled = buildKnowledgeSettingsParserConfig(
    parserConfigSchema.parse({
      ...values.parser_config,
      enable_children: false,
    }),
  )
  assert.equal(
    (disabled.parent_child as { use_parent_child: boolean }).use_parent_child,
    false,
  )
  const reloaded = buildKnowledgeSettingsFormValues(
    createKnowledgeBase({ ...disabled, parent_child: {} }),
    (value) => value,
  )
  assert.equal(reloaded.parser_config?.enable_children, false)
  assert.equal(
    parserConfigSchema.safeParse({ overlapped_percent: 0.31 }).success,
    false,
  )
})

test('knowledge names share trimmed UTF-8 byte limits without a legacy character pattern', () => {
  for (const name of [
    '中文知识库',
    '2026 reports - Q1',
    'name.with/punctuation',
    'a'.repeat(128),
    '中'.repeat(42) + 'ab',
    '😀'.repeat(32),
  ])
    assert.equal(getKnowledgeNameError(name), null)
  for (const name of ['a'.repeat(129), '中'.repeat(43), '😀'.repeat(33)])
    assert.equal(getKnowledgeNameError(name), 'tooLong')
  assert.equal(getKnowledgeNameError('  '), 'required')
  assert.equal(getKnowledgeNameError('  ' + 'a'.repeat(128) + '  '), null)
})

test('settings validate only the parser required by the selected mode', () => {
  const values = buildKnowledgeSettingsFormValues(
    createKnowledgeBase({}),
    (x) => x,
  )
  assert.equal(
    knowledgeSettingsFormSchema.safeParse({ ...values, name: '中'.repeat(43) })
      .success,
    false,
  )
  assert.equal(
    knowledgeSettingsFormSchema.safeParse({
      ...values,
      parseType: 2,
      parser_id: '',
      pipeline_id: 'a'.repeat(32),
    }).success,
    true,
  )
  for (const pipeline_id of ['', 'short', 'z'.repeat(32)])
    assert.equal(
      knowledgeSettingsFormSchema.safeParse({
        ...values,
        parseType: 2,
        pipeline_id,
      }).success,
      false,
    )
  assert.equal(
    knowledgeSettingsFormSchema.safeParse({
      ...values,
      parser_id: '',
      pipeline_id: 'a'.repeat(32),
    }).success,
    false,
  )
  assert.equal(
    knowledgeSettingsFormSchema.safeParse({ ...values, pipeline_id: '' })
      .success,
    true,
  )
})

test('RAPTOR methods migrate into ext and retain Psi bucket settings on save/reload', () => {
  const initial = createKnowledgeBase({
    raptor: {
      use_raptor: true,
      clustering_method: 'ahc',
      tree_builder: 'psi',
      ext: { psi_bucket_size: 64, future: false },
    },
  })
  const values = buildKnowledgeSettingsFormValues(initial, (value) => value)
  assert.equal(values.parser_config?.raptor?.ext?.clustering_method, 'ahc')
  assert.equal(values.parser_config?.raptor?.ext?.tree_builder, 'psi')
  const payload = buildKnowledgeSettingsParserConfig(
    parserConfigSchema.parse(values.parser_config),
  )
  const raptor = payload.raptor as Record<string, unknown>
  assert.equal(raptor.clustering_method, undefined)
  assert.equal(raptor.tree_builder, undefined)
  assert.deepEqual(raptor.ext, {
    clustering_method: 'ahc',
    tree_builder: 'psi',
    psi_bucket_size: 64,
    future: false,
  })
})

test('canonical RAPTOR clustering wins over stale flat values and survives save and reload', () => {
  const initial = createKnowledgeBase({
    raptor: {
      use_raptor: true,
      clustering_method: 'gmm',
      ext: {
        clustering_method: 'ahc',
        tree_builder: 'psi',
        future: { enabled: false },
      },
    },
  })
  const values = buildKnowledgeSettingsFormValues(initial, (value) => value)
  const payload = buildKnowledgeSettingsParserConfig(
    parserConfigSchema.parse(values.parser_config),
  )
  const reloaded = buildKnowledgeSettingsFormValues(
    createKnowledgeBase(payload),
    (value) => value,
  )
  assert.equal(reloaded.parser_config?.raptor?.ext?.clustering_method, 'ahc')
  assert.deepEqual(reloaded.parser_config?.raptor?.ext?.future, {
    enabled: false,
  })
  assert.equal(reloaded.parser_config?.raptor?.clustering_method, undefined)
  const defaults = buildKnowledgeSettingsFormValues(
    createKnowledgeBase({}),
    (value) => value,
  )
  assert.equal(defaults.parser_config?.raptor?.ext?.clustering_method, 'gmm')
  assert.equal(defaults.parser_config?.raptor?.ext?.tree_builder, 'raptor')
})

for (const budget of [512, 2048, 4096, 8196]) {
  test(`GraphRAG batch tokens ${budget} survive hydrate, validate, save and reload`, () => {
    const values = buildKnowledgeSettingsFormValues(
      createKnowledgeBase({
        graphrag: {
          use_graphrag: true,
          method: 'ner',
          batch_chunk_token_size: budget,
          future_option: { preserved: false },
        },
      }),
      (value) => value,
    )
    const validated = parserConfigSchema.parse(values.parser_config)
    const payload = buildKnowledgeSettingsParserConfig(validated)
    const reloaded = buildKnowledgeSettingsFormValues(
      createKnowledgeBase(JSON.parse(JSON.stringify(payload))),
      (value) => value,
    )
    assert.equal(
      reloaded.parser_config?.graphrag?.batch_chunk_token_size,
      budget,
    )
    assert.deepEqual(reloaded.parser_config?.graphrag?.future_option, {
      preserved: false,
    })
  })
}

test('GraphRAG batch tokens default only when absent and reject malformed values', () => {
  assert.equal(graphragSchema.parse({}).batch_chunk_token_size, 4096)
  for (const budget of [
    null,
    false,
    true,
    0,
    511,
    8197,
    512.5,
    '512',
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ]) {
    assert.equal(
      graphragSchema.safeParse({ batch_chunk_token_size: budget }).success,
      false,
    )
  }
})

test('RAPTOR prompts use the one placeholder the service fills in', () => {
  assert.match(DefaultRaptorPrompt, /\{cluster_content\}/)
  const promptOf = (prompt?: string) => {
    const stored = createKnowledgeBase({ raptor: { use_raptor: true, prompt } })
    const values = buildKnowledgeSettingsFormValues(stored, (value) => value)
    return values.parser_config?.raptor?.prompt
  }
  // Saved with the former default, which made every run fail.
  assert.equal(
    promptOf('Summarise:\n{content}\nEnd'),
    'Summarise:\n{cluster_content}\nEnd',
  )
  assert.equal(
    promptOf('{cluster_content} and {content}'),
    '{cluster_content} and {content}',
  )
})

test('pipeline hydration takes complete replacement families without changing the canvas', () => {
  const dsl = {
    components: {
      parser_0: {
        obj: {
          component_name: 'Parser',
          params: {
            pdf: { parse_method: 'naive', output_format: 'one' },
            doc: { output_format: 'one' },
            outputs: {},
          },
        },
      },
      sink: {
        obj: { component_name: 'Tokenizer', params: { fields: ['text'] } },
      },
    },
  }
  const original = structuredClone(dsl)
  const override = {
    parser_0: { pdf: { output_format: 'two' }, docx: { output_format: 'one' } },
  }
  for (const input of [dsl, { dsl }]) {
    assert.deepEqual(pipelineSettings(input, override), {
      parser_0: {
        pdf: { output_format: 'two' },
        doc: { output_format: 'one' },
        docx: { output_format: 'one' },
      },
      sink: { fields: ['text'] },
    })
  }
  assert.deepEqual(dsl, original)
})

test('switching modes never posts hidden parameters or edits for another pipeline', () => {
  const id = 'b'.repeat(32)
  const stored = {
    'Extractor:one': { auto_questions: 4, auto_keywords: 1, llm_id: 'private' },
    'Parser:2': { pdf: { remove_toc: true } },
    'Tokenizer:3': { embedding_model: 'retired' },
    'Sink:4': { future_key: 1 },
    imported: { auto_questions: 7, llm_id: 'private' },
  }
  const saved = buildKnowledgeSettingsFormValues(
    { ...createKnowledgeBase(stored), pipeline_id: id },
    (value) => value,
  )
  const sent = (values: typeof saved) =>
    buildKnowledgeSettingsUpdate('kb', values, saved).parser_config
  assert.equal(sent(saved), null)
  const questions = changePipelineSetting(
    undefined,
    id,
    'Extractor:one',
    undefined,
    'auto_questions',
    0,
    4,
  )
  const edits = changePipelineSetting(
    questions,
    id,
    'Parser:2',
    'pdf',
    'remove_toc',
    false,
    true,
  )
  const changed = { ...saved, pipeline_edits: edits }
  const validated = knowledgeSettingsFormSchema.parse(changed)
  assert.equal(hasSettingsChanges(changed, saved), true)
  assert.equal(hasChunkingChanges(validated, saved), true)
  assert.deepEqual(sent(validated), {
    'Extractor:one': { auto_questions: 0 },
    'Parser:2': { pdf: { remove_toc: false } },
  })
  assert.equal(sent({ ...validated, pipeline_id: 'c'.repeat(32) }), null)
  // What applies to the base itself goes along with them once it is changed.
  const both = sent({
    ...validated,
    parser_config: { ...validated.parser_config!, llm_id: 'graph@Provider' },
  })!
  assert.equal(both.llm_id, 'graph@Provider')
  assert.deepEqual(both['Extractor:one'], { auto_questions: 0 })
  assert.ok(!('chunk_token_num' in both))
  const builtin = buildKnowledgeSettingsUpdate('kb', {
    ...validated,
    parseType: 1,
  })
  for (const key of Object.keys(stored))
    assert.ok(!(key in (builtin.parser_config ?? {})))
  const restored = changePipelineSetting(
    edits,
    id,
    'Parser:2',
    'pdf',
    'remove_toc',
    true,
    true,
  )
  assert.deepEqual(restored, questions)
  assert.equal(
    changePipelineSetting(
      restored,
      id,
      'Extractor:one',
      undefined,
      'auto_questions',
      4,
      4,
    ),
    undefined,
  )
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { selectBuiltinParsers } from '@/types/document-parser'
import type { Document } from '@/types/api'
import { APIError } from '@/api/client'
import {
  hydrateParserDraft,
  serializeParserDraft,
  validateParserConfigPatch,
  requiredSourceParser,
  sourceParserChoices,
} from '../draft'
import { normalizeParserPipelinePage } from '../catalog'

const document = (extra: Record<string, unknown> = {}) =>
  ({
    id: 'doc',
    name: 'source.txt',
    type: 'doc',
    parser_id: 'naive',
    pipeline_id: null,
    parser_config: {
      old: null,
      raptor: { use_raptor: false, unknown: 9 },
      graphrag: { method: 'general' },
      image_context_size: 600,
      table_context_size: 900,
      overlapped_percent: 10,
      parent_child: { use_parent_child: true, children_delimiter: '\n#' },
      mineru_lang: 'Bulgarian',
      filename_embd_weight: null,
      pages: null,
      llm_id: 'legacy',
    },
    ...extra,
  }) as unknown as Document

test('noop and unrelated edits omit mounted defaults, preserve full snapshots, nested children and distinct large contexts', () => {
  const source = document()
  const before = structuredClone(source)
  const initial = hydrateParserDraft(source)
  const current = structuredClone(initial)
  current.parser_config.auto_keywords = 0
  current.parser_config.chunk_token_num = 512
  assert.deepEqual(serializeParserDraft(initial, current, {}), {})
  current.parser_config.auto_questions = 2
  assert.deepEqual(
    serializeParserDraft(initial, current, {
      parser_config: { auto_questions: true },
    }),
    {
      parser_config: { auto_questions: 2 },
    },
  )
  assert.equal(initial.parser_config.enable_children, true)
  assert.equal(initial.parser_config.children_delimiter, '\n#')
  assert.equal(initial.parser_config.overlapped_percent, 10)
  assert.deepEqual(source, before)
})

test('same builtin and pipeline omit mode; actual switches request one final mode without resetting draft config', () => {
  const initial = hydrateParserDraft(document())
  const current = structuredClone(initial)
  assert.deepEqual(serializeParserDraft(initial, current, {}), {})
  current.parseType = 2
  current.pipeline_id = 'a'.repeat(32)
  assert.deepEqual(serializeParserDraft(initial, current, {}), {
    pipeline_id: 'a'.repeat(32),
  })
  const pipeline = hydrateParserDraft(document({ pipeline_id: 'a'.repeat(32) }))
  assert.equal(pipeline.parseType, 2)
  assert.deepEqual(
    serializeParserDraft(pipeline, structuredClone(pipeline), {}),
    {},
  )
  const builtin = { ...pipeline, parseType: 1 as const }
  assert.deepEqual(serializeParserDraft(pipeline, builtin, {}), {
    chunk_method: 'naive',
    pipeline_id: '',
  })
  const general = hydrateParserDraft(document({ parser_id: 'general' }))
  assert.deepEqual(
    serializeParserDraft(general, structuredClone(general), {}),
    {},
  )
  assert.throws(
    () =>
      serializeParserDraft(initial, { ...initial, parser_id: 'general' }, {}),
    APIError,
  )
  assert.equal(hydrateParserDraft(document({ parser_id: null })).parser_id, '')
})

test('explicit context, child disable and partial metadata intents serialize only owned edits', () => {
  const initial = hydrateParserDraft(document())
  const current = structuredClone(initial)
  current.parser_config.image_table_context_window = 30
  assert.deepEqual(
    serializeParserDraft(initial, current, {
      parser_config: { image_table_context_window: true },
    }),
    { parser_config: { image_context_size: 30, table_context_size: 30 } },
  )
  current.parser_config.enable_children = false
  assert.deepEqual(
    serializeParserDraft(initial, current, {
      parser_config: { enable_children: true },
    }),
    { parser_config: { enable_children: false, children_delimiter: '' } },
  )
  current.parser_config.metadata = []
  assert.deepEqual(
    serializeParserDraft(initial, current, {
      parser_config: { metadata: true },
    }),
    { parser_config: { metadata: [] } },
  )
  // react-hook-form 7.90+ reports an edited list item by item.
  current.parser_config.metadata = [{ key: 'author', type: 'string' }]
  assert.deepEqual(
    serializeParserDraft(initial, current, {
      parser_config: { metadata: [{ key: true, type: true }] },
    }),
    { parser_config: { metadata: [{ key: 'author', type: 'string' }] } },
  )
  const schema = hydrateParserDraft(
    document({
      parser_config: {
        metadata: {
          type: 'object',
          properties: {
            author: { description: 'old' },
            title: { description: 'preserve' },
          },
        },
      },
    }),
  )
  const edited = structuredClone(schema)
  ;(edited.parser_config.metadata as any).properties.author.description = 'new'
  assert.deepEqual(
    serializeParserDraft(schema, edited, {
      parser_config: {
        metadata: { properties: { author: { description: true } } },
      },
    }),
    {
      parser_config: {
        metadata: { properties: { author: { description: 'new' } } },
      },
    },
  )
})

test('strict configuration accepts actual document bounds and refuses invalid or conflicting intention', () => {
  for (const config of [
    { chunk_token_num: 8192, auto_keywords: 32 },
    { enable_children: false, children_delimiter: '' },
    { mineru_lang: 'Turkish' },
    { pages: [[1, 5]] },
    { pages: [[1, 100000]] },
    { overlapped_percent: 90 },
    { image_context_size: 5000 },
  ])
    assert.doesNotThrow(() => validateParserConfigPatch(config))
  for (const config of [
    { chunk_token_num: 8193 },
    { chunk_token_num: '512' },
    { auto_questions: 11 },
    { html4excel: 'false' },
    { delimiter: '' },
    { children_delimiter: '' },
    { enable_children: null },
    { overlapped_percent: Infinity },
    { parent_child: { use_parent_child: true }, enable_children: false },
    { pages: [[1, 1]] },
    { field_map: {} },
    { unknown: null },
    { image_context_size: -1 },
    { mineru_lang: 'unlisted' },
  ])
    assert.throws(() => validateParserConfigPatch(config), APIError)
})

test('source hints use actual automatic types and do not rewrite their names', () => {
  for (const [name, type, expected] of [
    ['x.txt', 'visual', 'picture'],
    ['x.png', 'doc', 'picture'],
    ['x.wav', 'doc', 'audio'],
    ['x.txt', 'aural', 'audio'],
    ['x.pptx', 'doc', 'presentation'],
    ['x.eml', 'doc', 'email'],
  ])
    assert.equal(requiredSourceParser({ name, type }), expected)
  assert.equal(requiredSourceParser({ name: 'x.pdf', type: 'doc' }), undefined)
})

test('catalog filters actual tenant_id and category, rather than user_id or visible foreign teams', () => {
  const a = 'a'.repeat(32)
  const b = 'b'.repeat(32)
  const result = normalizeParserPipelinePage(
    {
      total: 4,
      canvas: [
        {
          id: a,
          title: { zh: '目录', en: 'Catalog' },
          tenant_id: 'owner',
          user_id: 'unrelated',
          canvas_category: 'dataflow_canvas',
        },
        {
          id: b,
          title: 'Foreign',
          tenant_id: 'foreign',
          user_id: 'owner',
          canvas_category: 'dataflow_canvas',
        },
        {
          id: b,
          title: 'Wrong category',
          tenant_id: 'owner',
          canvas_category: 'agent_canvas',
        },
        {
          id: b,
          title: 'Missing owner',
          user_id: 'owner',
          canvas_category: 'dataflow_canvas',
        },
      ],
    },
    'owner',
    2,
    50,
  )
  assert.deepEqual(
    result.rows.map((row) => row.id),
    [a],
  )
  assert.equal(result.total, 4)
  assert.throws(
    () =>
      normalizeParserPipelinePage({ canvas: [], total: -1 }, 'owner', 1, 50),
    APIError,
  )
})

test('built-in metadata default display never becomes clear intent; explicit empty remains a patch', () => {
  const initial = hydrateParserDraft(
    document({
      parser_config: {
        built_in_metadata: ['filename'],
        metadata: [{ key: 'author' }],
      },
    }),
  )
  const current = structuredClone(initial)
  current.parser_config.built_in_metadata = []
  assert.deepEqual(serializeParserDraft(initial, current, {}), {})
  assert.deepEqual(
    serializeParserDraft(initial, current, {
      parser_config: { built_in_metadata: true },
    }),
    { parser_config: { built_in_metadata: [] } },
  )
  assert.deepEqual(initial.parser_config.built_in_metadata, ['filename'])
})

test('an unrelated PDF edit never adds a page cap or replaces the saved range', () => {
  for (const pages of [undefined, [[1, 100000]], [[1400, 2500]]]) {
    const source = document({
      suffix: 'pdf',
      parser_config: {
        layout_recognize: 'DeepDOC',
        ...(pages ? { pages } : {}),
      },
    })
    const initial = hydrateParserDraft(source)
    const next = structuredClone(initial)
    next.parser_config.chunk_token_num = 256
    assert.deepEqual(
      serializeParserDraft(initial, next, {
        parser_config: { chunk_token_num: true },
      }),
      { parser_config: { chunk_token_num: 256 } },
    )
  }
})

test('automatic RAPTOR belongs to the document and only patches the explicit switch', () => {
  const initial = hydrateParserDraft(
    document({ parser_config: { raptor: { use_raptor: true, unknown: 2 } } }),
  )
  assert.deepEqual(serializeParserDraft(initial, initial, {}), {})
  const dirty = { parser_config: { raptor: { do_raptor: true } } }
  const draft = (value: unknown) => ({
    ...initial,
    parser_config: {
      raptor: { do_raptor: value, use_raptor: true, unknown: 2 },
    },
  })
  const patch = serializeParserDraft(initial, draft(true), dirty)
  assert.deepEqual(patch, { parser_config: { raptor: { do_raptor: true } } })
  const reopened = hydrateParserDraft(document(draft(true)))
  assert.deepEqual(serializeParserDraft(reopened, draft(false), dirty), {
    parser_config: { raptor: { do_raptor: false } },
  })
  assert.throws(
    () => serializeParserDraft(initial, draft('false'), dirty),
    APIError,
  )
})

test('document method options match file readers and preserve automatic sources', () => {
  const choices = (name: string, type: string = 'doc') =>
    sourceParserChoices(document({ name, type }))
  assert.deepEqual(choices('paper.PDF'), [
    'naive',
    'resume',
    'manual',
    'paper',
    'book',
    'laws',
    'presentation',
    'one',
    'qa',
  ])
  assert.equal(choices('guide.docx').includes('manual'), true)
  assert.equal(choices('guide.doc').includes('qa'), false)
  assert.equal(choices('guide.docx').includes('qa'), true)
  assert.equal(choices('guide.txt').includes('book'), true)
  for (const ext of ['xls', 'XLSX', 'csv', 'txt']) {
    assert.equal(choices('table.' + ext).includes('table'), true)
    assert.equal(choices('table.' + ext).includes('tag'), false)
  }
  for (const ext of ['md', 'MDX', 'markdown'])
    assert.deepEqual(choices('guide.' + ext), ['naive', 'qa'])
  for (const name of ['data.json', 'data.unknown', 'README'])
    assert.deepEqual(choices(name), ['naive'])
  assert.deepEqual(choices('guide.pdf', 'visual'), ['picture'])
  assert.deepEqual(choices('scan', 'aural'), ['audio'])
  assert.deepEqual(choices('key.PPTX'), ['presentation'])
  assert.deepEqual(choices('message.eml'), ['email'])
})

test('parser permissions intersect tenant order, aliases, source and engine', () => {
  const catalog = ['tag', 'book', 'naive', 'qa', 'knowledge_graph'].map(
    (parser_id) => ({
      parser_id,
      title: parser_id,
      enabled: parser_id !== 'qa',
    }),
  )
  assert.deepEqual(
    selectBuiltinParsers(catalog, '  , ').map((item) => item.value),
    ['naive', 'qa', 'book'],
  )
  const choices = selectBuiltinParsers(
    catalog,
    'book:Team:books,tag:Tag, general:General,naive:Duplicate,qa:Ask,missing,knowledge_graph',
    sourceParserChoices(document()),
  )
  assert.deepEqual(
    choices.map((item) => item.value),
    ['book', 'naive', 'qa'],
  )
  assert.equal(choices[0].name, 'Team:books')
  assert.equal(choices[2].disabled, true)
  assert.equal(choices[1].name, '')
  assert.equal(choices[2].name, 'Ask')
  assert.deepEqual(
    selectBuiltinParsers(catalog, 'book,tag', ['naive', 'qa']),
    [],
  )
  assert.deepEqual(selectBuiltinParsers(catalog, 'missing,knowledge_graph'), [])
  assert.deepEqual(selectBuiltinParsers(catalog, ':invalid'), [])
  assert.deepEqual(selectBuiltinParsers([], 'general'), [])
})

test('Go uses catalog order without widening the workspace or re-enabling tag', () => {
  const catalog = ['tag', 'book', 'naive', 'qa', 'unknown'].map(
    (parser_id) => ({
      parser_id,
      title: parser_id,
      enabled: parser_id !== 'qa',
    }),
  )
  const prefs = 'general:Plain,qa:Support,tag:Tags'
  const go = selectBuiltinParsers(catalog, prefs, undefined, 'go')
  assert.deepEqual(
    go.map((item) => item.value),
    ['naive', 'qa'],
  )
  assert.equal(go[1].disabled, true)
  assert.equal(go[0].name, 'Plain')
  assert.deepEqual(
    selectBuiltinParsers(catalog, prefs, undefined, 'python').map(
      (item) => item.value,
    ),
    ['naive', 'qa'],
  )
  assert.deepEqual(
    selectBuiltinParsers(catalog, '', ['book', 'naive'], 'go').map(
      (item) => item.value,
    ),
    ['book', 'naive'],
  )
  assert.deepEqual(
    selectBuiltinParsers(catalog, 'missing', undefined, 'go'),
    [],
  )
})

test('respects image suffixes on existing documents without widening unrelated names', () => {
  for (const ext of 'png jpg jpeg gif bmp tiff tif webp svg ico avif heic apng'.split(
    ' ',
  )) {
    for (const suffix of [ext, ext.toUpperCase()]) {
      assert.equal(
        requiredSourceParser({ name: 'image.v2.' + suffix, type: 'doc' }),
        'picture',
        suffix,
      )
    }
  }
  for (const name of [
    'HEIC',
    'png',
    'movie.png.txt',
    'sample.heic.docx',
    'file.apng.pdf',
    'a.jpg.',
  ]) {
    assert.equal(requiredSourceParser({ name, type: 'doc' }), undefined, name)
  }
})

test('a document sends changed leaves for the selected graph and discards stale graph fields', () => {
  const a = 'a'.repeat(32),
    b = 'b'.repeat(32)
  const first = hydrateParserDraft(
    document({
      pipeline_id: a,
      parser_config: {
        read: { pdf: { remove_toc: true } },
        untouched: { fields: ['keep'] },
      },
    }),
  )
  const patch = {
    read: { pdf: { remove_toc: false } },
    more: { auto_questions: 0, fields: [] },
  }
  const next = { ...first, pipeline_edits: { pipelineId: a, patch } }
  const submitted = serializeParserDraft(first, next, {})
  assert.deepEqual(submitted, { parser_config: patch })
  assert.deepEqual(
    serializeParserDraft(first, { ...next, pipeline_id: b }, {}),
    { pipeline_id: b },
  )
  assert.deepEqual(serializeParserDraft(first, { ...next, parseType: 1 }, {}), {
    chunk_method: 'naive',
    pipeline_id: '',
  })
  assert.deepEqual(
    serializeParserDraft(
      first,
      { ...next, pipeline_id: b, pipeline_edits: { pipelineId: b, patch } },
      {},
    ),
    { pipeline_id: b, parser_config: patch },
  )
  patch.more.auto_questions = 4
  assert.deepEqual(submitted.parser_config?.more, {
    auto_questions: 0,
    fields: [],
  })
  const invalid: Record<string, Record<string, unknown>>[] = [
    { File: { foo: 1 } },
    { read: { outputs: {} } },
    { constructor: { property: 1 } },
  ]
  for (const extra of invalid) {
    assert.throws(
      () =>
        serializeParserDraft(
          first,
          { ...first, pipeline_edits: { pipelineId: a, patch: extra } },
          {},
        ),
      APIError,
    )
  }
})

test('partial document clustering edits preserve zero and do not submit stored siblings', () => {
  const initial = hydrateParserDraft(
    document({
      parser_config: {
        raptor: {
          use_raptor: true,
          clustering_threshold: 0.3,
          clustering_ratio: 0.5,
          max_token: 512,
          extension: true,
        },
      },
    }),
  )
  const change = (value: unknown) => {
    const next = structuredClone(initial)
    next.parser_config.raptor!.clustering_ratio = value
    return serializeParserDraft(initial, next, {
      parser_config: { raptor: { clustering_ratio: true } },
    })
  }
  assert.deepEqual(change(0), {
    parser_config: { raptor: { clustering_ratio: 0 } },
  })
  for (const invalid of [false, '0.2', -1, 1.1, null])
    assert.throws(() => change(invalid))
})

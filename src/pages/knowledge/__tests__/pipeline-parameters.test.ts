import assert from 'node:assert/strict'
import test from 'node:test'
import {
  nodeDraft,
  readOnlyChanges,
  pipelineNodes,
  updateOperator,
  type PipelineNode,
} from '../settings/pipeline-parameters'

test('imported components use dependency order across branches and duplicate edges', () => {
  const graph = {
    components: {
      save: {
        obj: { component_name: 'Tokenizer' },
        upstream: ['tag', 'split'],
      },
      tag: { obj: { component_name: 'Extractor' }, upstream: ['read'] },
      split: { obj: { component_name: 'TitleChunker' } },
      read: {
        obj: {
          component_name: 'Parser',
          params: {
            setups: { pdf: { remove_toc: true }, ppt: { layout: 'text' } },
            outputs: { chunks: {} },
          },
        },
        downstream: ['split', 'tag', 'absent'],
      },
      file: { obj: { component_name: 'File' } },
    },
    graph: {
      edges: [
        { source: 'file', target: 'read' },
        { source: 'tag', target: 'save' },
        null,
      ],
    },
  }
  const saved = {
    read: { pdf: { remove_toc: false } },
    removedNode: { visible: false },
  }
  const nodes = pipelineNodes({ dsl: graph }, saved)
  assert.deepEqual(
    nodes.map((n) => n.id),
    ['read', 'tag', 'split', 'save'],
  )
  assert.deepEqual(nodes[0].params, {
    pdf: { remove_toc: false },
    ppt: { layout: 'text' },
  })
  assert.equal(graph.components.read.obj.params.setups.pdf.remove_toc, true)
})

test('cycles, unreachable nodes and missing canvas data terminate in stable order', () => {
  const components = {
    b: { obj: { component_name: 'TokenChunker' }, downstream: ['a'] },
    a: { obj: { component_name: 'Extractor' }, downstream: ['b'] },
    c: { obj: { component_name: 'Parser' } },
    unknown: { obj: { component_name: 'unsupported' } },
  }
  assert.deepEqual(
    pipelineNodes({ components }, undefined).map((n) => n.id),
    ['c', 'b', 'a'],
  )
  assert.deepEqual(
    pipelineNodes(null, { 'TitleChunker:AA': {}, unknown: {} }).map(
      (n) => n.id,
    ),
    ['TitleChunker:AA'],
  )
})

test('operator confirmation preserves pending edits, skips defaults and honors explicit empty values', () => {
  const node: PipelineNode = {
    id: 'read',
    name: 'parser',
    params: {
      pdf: { remove_toc: false, limit: 2, tags: ['a', 'b'], prompt: 'use' },
    },
  }
  const prior = {
    pipelineId: 'canvas',
    patch: { read: { pdf: { remove_toc: true } }, another: { limit: 1 } },
  }
  const initial = nodeDraft(node.params, prior.patch.read)
  assert.deepEqual(initial.pdf, {
    remove_toc: true,
    limit: 2,
    tags: ['a', 'b'],
    prompt: 'use',
  })
  const defaults = { ...initial, default_field: 100 }
  assert.equal(updateOperator(prior, 'canvas', node, defaults, defaults), prior)
  const next = {
    ...defaults,
    pdf: { remove_toc: false, limit: 0, tags: [], prompt: '' },
    outputs: { ignored: true },
  }
  assert.deepEqual(updateOperator(prior, 'canvas', node, defaults, next), {
    pipelineId: 'canvas',
    patch: {
      read: { pdf: { limit: 0, tags: [], prompt: '' } },
      another: { limit: 1 },
    },
  })
  assert.equal(prior.patch.read.pdf.remove_toc, true)
  assert.equal(updateOperator(prior, 'new', node, initial, initial), undefined)
  assert.equal(
    updateOperator(
      { pipelineId: 'canvas', patch: { read: prior.patch.read } },
      'canvas',
      node,
      initial,
      node.params,
    ),
    undefined,
  )
})

test('changing a nested flag to false only sends the changed key', () => {
  const node: PipelineNode = {
    id: 'parser1',
    name: 'parser',
    params: { pdf: { remove_toc: true, remove_headers: true } },
  }
  const draft = nodeDraft(node.params, { pdf: { remove_toc: false } })
  assert.deepEqual(updateOperator(undefined, 'abc', node, node.params, draft), {
    pipelineId: 'abc',
    patch: { parser1: { pdf: { remove_toc: false } } },
  })
})

test('Go builtin defaults follow flat worker overrides while custom graphs stay independent', () => {
  const graph = {
    components: {
      split: {
        obj: {
          component_name: 'TokenChunker',
          params: { chunk_token_size: 256 },
        },
      },
      'Extractor:AutoExtractDefault': {
        obj: { component_name: 'Extractor', params: { auto_questions: 1 } },
      },
    },
  }
  const stored = {
    chunk_token_num: 301,
    auto_questions: 0,
    split: { chunk_token_size: 180 },
  }
  assert.deepEqual(
    pipelineNodes(graph, stored, 'naive').map((node) => node.params),
    [{ chunk_token_size: 301 }, { auto_questions: 0 }],
  )
  assert.deepEqual(
    pipelineNodes(graph, stored).map((node) => node.params),
    [{ chunk_token_size: 180 }, { auto_questions: 1 }],
  )
  assert.equal(graph.components.split.obj.params.chunk_token_size, 256)
})

test('Go builtins allow legacy values but reject edits the worker will discard', () => {
  const graph = {
    components: {
      split: {
        obj: {
          component_name: 'TokenChunker',
          params: { children_delimiters: [], chunk_token_size: 128 },
        },
      },
      label: {
        obj: {
          component_name: 'Extractor',
          params: { llm_id: '', auto_keywords: 1 },
        },
      },
    },
  }
  const stored = {
    parent_child: { use_parent_child: false },
    label: { tag_file_id: 'legacy' },
  }
  const [split, label] = pipelineNodes(graph, stored, 'general')
  assert.deepEqual(
    readOnlyChanges(label, label.params, { ...label.params, auto_keywords: 0 }),
    [],
  )
  assert.deepEqual(
    readOnlyChanges(label, label.params, {
      ...label.params,
      llm_id: 'x',
      tag_file_id: 'new',
    }),
    ['llm_id', 'tag_file_id'],
  )
  const next = { ...split.params, children_delimiters: ['.'] }
  assert.deepEqual(readOnlyChanges(split, split.params, next), [
    'children_delimiters',
  ])
  for (const id of [undefined, 'email']) {
    assert.deepEqual(
      readOnlyChanges(pipelineNodes(graph, stored, id)[0], split.params, next),
      [],
    )
  }
})

test('explicit tag counts and file removal survive node overrides without rewriting prompts', () => {
  const node: PipelineNode = {
    id: 'Extractor:x',
    name: 'extractor',
    params: { auto_tags: 3, tag_file_id: 'old', prompts: 'Prompt' },
  }
  for (const edits of [
    { auto_tags: 0 },
    { auto_tags: 1, tag_file_id: 'new' },
    { auto_tags: 10 },
    { tag_file_id: '' },
  ]) {
    const draft = nodeDraft(node.params, edits)
    assert.equal(draft.prompts, 'Prompt')
    assert.deepEqual(
      updateOperator(undefined, 'canvas', node, node.params, draft),
      {
        pipelineId: 'canvas',
        patch: { 'Extractor:x': edits },
      },
    )
  }
})

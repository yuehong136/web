import type { MethodDraft } from '@/api/compiled-methods'
export const id = (c: string) => c.repeat(32)
export const proof = id('c') + id('a')
export const origin = { dataset: id('b'), node: 'a'.repeat(16) }
export const citation = {
  source: { document: id('d'), chunk: 'native_02', digest: proof },
  excerpt: '片名最多六字',
  truncated: false,
}
export const draft: MethodDraft = {
  title: '岚',
  trigger: '片名',
  exclude: '字幕',
  inputs: '角色',
  deliverable: '一行片名',
  checks: [
    {
      basis: 'direct',
      source: citation.source,
      instruction: '不超过六字',
      kind: 'max_chars',
      value: '6',
    },
  ],
  eligible: '给岚取片名',
  unrelated: '片名字幕',
  example: '星引',
}
export const pin = {
  provider: 'knowledge',
  space_id: origin.dataset,
  skill_id: id('e'),
  version: '1',
  version_id: id('a'),
  digest: proof,
}
export const active = {
  version: 1,
  version_id: pin.version_id,
  proof,
  build: id('d'),
  status: 'current',
  draft,
  pin,
  examples: { positive: true, negative: true, checks: [true], passed: true },
  instructions: 'only rules',
  citations: [citation],
  changed: [],
}
export const desk = {
  source: {
    id: origin.node,
    dataset_id: origin.dataset,
    build: id('d'),
    source: proof,
    label: 'lan-title',
    current: true,
    documents: [{ id: id('d'), name: '标题规范' }],
  },
  head: '0'.repeat(64),
  edition: 1,
  active,
  trial: null,
}

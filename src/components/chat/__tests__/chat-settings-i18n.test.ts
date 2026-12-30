import {
  agentLanguageOptions,
  searchLanguageOptions,
} from '@/constants/retrieval-languages'
import assert from 'node:assert/strict'
import test from 'node:test'
import { LANGUAGE_OPTIONS } from '@/pages/knowledge/create/constants'
import { generationPresetOptions } from '@/constants/llm'
import { SLIDER_PRESETS } from '@/components/ui/slider-with-input.constants'
import enUS from '@/locales/en-US/chat'
import { resource as koKR } from '@/locales/ko-KR/chat'
import zhCN from '@/locales/zh-CN/chat'
import { CROSS_LANGUAGE_OPTIONS } from '../chat-settings.constants'

type Resource = Record<string, unknown>

const leafKeys = (node: Resource, prefix = ''): string[] =>
  Object.entries(node).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? leafKeys(value as Resource, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )

const lookup = (resource: Resource, key: string) =>
  key
    .split('.')
    .reduce<unknown>((node, part) => (node as Resource)?.[part], resource)

test('zh-CN and en-US chat resources define the same keys', () => {
  assert.deepEqual(leafKeys(enUS).sort(), leafKeys(zhCN).sort())
})

test('label keys stored in chat setting options resolve in both languages', () => {
  const keys = [
    ...generationPresetOptions.flatMap((option) => [
      option.labelKey,
      option.descriptionKey,
    ]),
    ...CROSS_LANGUAGE_OPTIONS.map((option) => option.labelKey),
  ]

  for (const resource of [zhCN, enUS]) {
    for (const key of keys) {
      assert.equal(typeof lookup(resource, key), 'string', key)
    }
  }
})

test('model parameters are named and explained in both languages', () => {
  for (const [name, preset] of Object.entries(SLIDER_PRESETS)) {
    // The presets hold numbers; what is read is copy.
    for (const value of Object.values(preset))
      assert.notEqual(typeof value, 'string', name)
    for (const resource of [zhCN, enUS])
      for (const key of [name, `${name}Tip`])
        assert.equal(
          typeof lookup(resource, `chat.llmParameters.${key}`),
          'string',
          key,
        )
  }
})

test('Dutch is selectable in knowledge creation, chat, search and Agent retrieval', () => {
  assert.ok(LANGUAGE_OPTIONS.includes('Dutch'))
  for (const options of [
    CROSS_LANGUAGE_OPTIONS,
    searchLanguageOptions,
    agentLanguageOptions,
  ]) {
    assert.equal(options.filter(({ value }) => value === 'Dutch').length, 1)
  }
})

test('retrieval help covers deep search, attachments and a blank reply', () => {
  for (const resource of [zhCN, enUS, koKR]) {
    for (const key of [
      'tocEnhance',
      'tocEnhanceTip',
      'useKnowledgeGraph',
      'useKnowledgeGraphTip',
    ])
      assert.equal(lookup(resource, 'chat.settings.' + key), undefined)
  }
  const key = 'chat.settings.emptyResponseTip'
  assert.match(String(lookup(zhCN, key)), /普通.*深度检索.*附件.*留空.*模型/)
  assert.match(
    String(lookup(enUS, key)),
    /standard or deep search.*attachment.*blank.*model/,
  )
  assert.match(String(lookup(koKR, key)), /일반 검색.*심층 검색.*첨부.*모델/)
})

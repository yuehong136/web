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

test('knowledge graph help explains the extra retrieval time in each locale', () => {
  const key = 'chat.settings.useKnowledgeGraphTip'
  const tip = String(lookup(zhCN, key))
  assert.match(tip, /实体.*关系.*。.*检索.*时间。$/)
  assert.doesNotMatch(tip, /[？?]/)
  assert.match(String(lookup(enUS, key)), /extra searches may take longer/)
  assert.match(String(lookup(koKR, key)), /추가 검색.*응답 시간/)
})

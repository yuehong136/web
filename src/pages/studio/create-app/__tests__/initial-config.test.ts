import assert from 'node:assert/strict'
import test from 'node:test'
import { createInitialEditorConfig } from '../initial-config'

test('starts a new app in Chinese only for a Chinese interface', () => {
  const params = {} as Parameters<typeof createInitialEditorConfig>[0]
  const chinese = createInitialEditorConfig(params, 'zh-CN')
  assert.match(chinese.systemPrompt, /智能助手/)
  for (const locale of ['en-US', 'ko-KR'] as const) {
    const config = createInitialEditorConfig(params, locale)
    assert.equal(config.name, 'New application')
    assert.doesNotMatch(JSON.stringify(config), /[\u4e00-\u9fff]/)
  }
})

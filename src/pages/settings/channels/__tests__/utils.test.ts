import assert from 'node:assert/strict'
import { test } from 'node:test'
import type {
  ChannelBinding,
  ChannelFormField,
  ChatChannel,
} from '@/api/channel'
import {
  assembleConfig,
  buildFormValues,
  missingRequiredFields,
} from '../form-spec'
import { isBindingRevisionStale } from '../utils'

const binding = (overrides: Partial<ChannelBinding> = {}): ChannelBinding => ({
  target_type: 'multirag.canvas_agent',
  target_id: 'agent-1',
  target_revision_id: 'revision-1',
  policy: { private_chat_only: true },
  enabled: true,
  ...overrides,
})

test('a stale bound release warns even while the runner is connected', () => {
  assert.equal(isBindingRevisionStale(binding({ revision_stale: true })), true)
})

test('a current release does not warn', () => {
  assert.equal(
    isBindingRevisionStale(binding({ revision_stale: false })),
    false,
  )
})

test('an unresolved or absent flag never invents a warning', () => {
  // Mutation responses and dialog targets carry null, older servers omit it.
  assert.equal(isBindingRevisionStale(binding({ revision_stale: null })), false)
  assert.equal(isBindingRevisionStale(binding()), false)
  assert.equal(isBindingRevisionStale(null), false)
  assert.equal(isBindingRevisionStale(undefined), false)
})

const channelWithConfig = (config: Record<string, unknown>): ChatChannel => ({
  id: 'existing',
  name: 'Existing',
  channel: 'feishu',
  config,
  status: 0,
  generation: 1,
  binding: null,
  secret: { configured: true, version: 1 },
})

test('domain edits read both stored shapes and use the advertised submit path', () => {
  const domain: ChannelFormField = {
    path: 'domain',
    submit_path: 'credential.domain',
    kind: 'select',
    label: 'Domain',
    default: 'feishu',
  }
  const fresh = buildFormValues([domain])
  assert.deepEqual(assembleConfig([domain], fresh), {
    credential: { domain: 'feishu' },
  })
  for (const config of [
    { domain: 'lark' },
    { credential: { domain: 'lark' } },
  ]) {
    const edit = buildFormValues([domain], channelWithConfig(config))
    assert.deepEqual(assembleConfig([domain], edit), {
      credential: { domain: 'lark' },
    })
  }
})

test('changing connection mode requires its own secret and excludes hidden fields from submission', () => {
  const fields: ChannelFormField[] = [
    {
      path: 'credential.connection_type',
      label: 'Mode',
      kind: 'select',
      required: true,
      default: 'webhook',
    },
    {
      path: 'credential.corp_secret',
      label: 'App secret',
      kind: 'password',
      secret: true,
      required: true,
      visible_when: { 'credential.connection_type': 'webhook' },
    },
    {
      path: 'credential.secret',
      label: 'Bot secret',
      kind: 'password',
      secret: true,
      required: true,
      visible_when: { 'credential.connection_type': 'websocket' },
    },
  ]
  const old = buildFormValues(fields, channelWithConfig({ credential: {} }))
  assert.equal(old.config['credential/connection_type'], 'webhook')
  assert.deepEqual(missingRequiredFields(fields, old, true, old.config), [])
  const changed = {
    config: { 'credential/connection_type': 'websocket' },
    secrets: { 'credential/corp_secret': 'unsent', 'credential/secret': '' },
  }
  assert.deepEqual(missingRequiredFields(fields, changed, true, old.config), [
    'credential.secret',
  ])
  changed.secrets['credential/secret'] = 'new'
  assert.deepEqual(missingRequiredFields(fields, changed, true, old.config), [])
  assert.deepEqual(assembleConfig(fields, changed), {
    credential: { connection_type: 'websocket', secret: 'new' },
  })
})

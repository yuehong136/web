import test from 'node:test'
import assert from 'node:assert/strict'
import { verifiedMethodReceipt } from '@/api/method-receipt'
import type { MethodUse } from '@/api/skill-use-contract'
import { useHomeChatOptions } from '../../hooks/use-home-chat-options'
import { homeRequest } from '../home-request'

const use: MethodUse = {
  pin: {
    provider: 'studio',
    space_id: 'builtin',
    skill_id: 'push',
    version_id: 'push',
    version: '1',
    digest: 'a'.repeat(64),
  },
  implicit: false,
  files: [],
}
const input: Parameters<typeof homeRequest>[0] = {
  selectedModelId: 'model-test',
  selectedMCPIds: [],
  files: [],
  history: [
    {
      id: 'one',
      timestamp: '',
      role: 'assistant',
      content: 'earlier response',
    },
  ],
  userMessage: { id: 'two', timestamp: '', role: 'user', content: 'one shot' },
  choices: [{ use, name: 'steady' }],
}
test('an approved skill turn has the exact current text and references only', () => {
  const req = homeRequest(input)
  assert.deepEqual(req.methods, [use])
  assert.deepEqual(req.messages, [{ role: 'user', content: 'one shot' }])
  assert.deepEqual(req.files, [])
  assert.throws(
    () => homeRequest({ ...input, selectedMCPIds: ['unconfirmed'] }),
    /SKILL_TEXT_ONLY/,
  )
  const plain = homeRequest({ ...input, choices: [] })
  assert.equal(plain.messages?.length, 2)
  assert.ok(!('methods' in plain))
})
test('receipt matches Python ordered resources and binds the activation mode and version', async () => {
  const digest =
    '4055d46a3a8e50ce1617f72a9d9b180f2b790adcfb3678b0cd3103a2bf74c9ce'
  assert.equal(await verifiedMethodReceipt([use], digest), digest)
  assert.equal(
    await verifiedMethodReceipt([{ ...use, implicit: true }], digest),
    null,
  )
  assert.equal(
    await verifiedMethodReceipt(
      [{ ...use, pin: { ...use.pin, version: '2' } }],
      digest,
    ),
    null,
  )
  assert.equal(await verifiedMethodReceipt([use], null), null)
})

test('a lazy model turn uses options from the moment of submission', () => {
  const approved = useHomeChatOptions.getState()
  try {
    approved.setMcpTimeout(1250)
    approved.setVerboseToolUse(false)
    const request = homeRequest(input, approved)
    assert.equal(request.mcp_timeout, approved.mcpTimeout)
    assert.equal(request.verbose_tool_use, approved.verboseToolUse)
    assert.deepEqual(request.messages, [{ role: 'user', content: 'one shot' }])
    assert.deepEqual(request.methods, [use])
  } finally {
    useHomeChatOptions.setState(approved, true)
  }
})

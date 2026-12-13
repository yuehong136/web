import { expect, it } from 'vitest'
import { publicSandboxConfig } from '../config-values'
import { sandboxReceipt, sandboxRequestFailure } from '../sandbox-receipt'

const details = {
  exit_code: 0,
  execution_time: 0,
  stdout: '2 + 2 = 4\nTEST_PASSED\n',
  stderr: '',
}
const response = { success: true, message: 'Test passed', details }

it.each([
  { config: { settings: { secret: 'hidden' } } },
  { config: { endpoint: 'https://user:opaque@service.test' } },
  { config: { endpoint: 'https://service.test/?api_key=opaque' } },
  { config: { privateKey: 'opaque' } },
  { environment_overrides: ['api_key=opaque'] },
])('rejects unsafe configuration before caching it', (payload) => {
  const config = {
    provider_type: 'self_managed',
    active_provider_type: 'self_managed',
    effective_provider_type: 'self_managed',
    config: {},
    configured_secrets: [],
    environment_overrides: [],
    ...payload,
  }
  expect(
    publicSandboxConfig(config as Parameters<typeof publicSandboxConfig>[0]),
  ).toBeNull()
})

it.each([
  { ...response, success: false },
  { ...response, details: { ...details, exit_code: 1 } },
  { ...response, details: { ...details, stdout: 'NOT_TEST_PASSED' } },
  { ...response, details: { ...details, stdout: 'expected TEST_PASSED' } },
  { ...response, details: { ...details, stdout: '', stderr: 'TEST_PASSED' } },
])('requires success, zero exit and the stdout marker together', (input) => {
  const receipt = sandboxReceipt(input, {}, {})
  expect(receipt.status).toBe('failed')
})

it.each([
  null,
  {},
  { ...response, success: 'true' },
  { ...response, config: { api_key: 'redacted' } },
  { ...response, details: { ...details, exit_code: 0.5 } },
  { ...response, details: { ...details, execution_time: -1 } },
  { ...response, details: { ...details, execution_time: Infinity } },
  { ...response, details: { ...details, stdout: null } },
  { ...response, details: { ...details, stderr: undefined } },
])('requires complete execution metadata', (input) => {
  expect(sandboxReceipt(input, {}, {})).toEqual({
    status: 'unverified',
    reason: 'incomplete',
  })
})

it.each([
  '-----BEGIN OPENSSH PRIVATE KEY-----\nhidden-key\n-----END OPENSSH PRIVATE KEY-----',
  'Bearer opaque',
  'e2b_sk_controlled',
  'eyJcontrolled.payload.signature',
  'https://user:opaque@service.test',
  'https://service.test?api_key=opaque',
  '{"password":"opaque"}',
  'hidden-key',
])('omits an affected stream without losing the safe one', (stderr) => {
  const receipt = sandboxReceipt(
    { ...response, details: { ...details, stderr } },
    { custom: 'line-one\nhidden-key\nline-three' },
    { custom: { type: 'string', secret: true } },
  )
  expect(receipt).toEqual({
    status: 'passed',
    exitCode: 0,
    seconds: 0,
    stdout: details.stdout,
    stderr: '',
    withheld: true,
    missingMarker: false,
  })
})

it('identifies the cleanup failure without forwarding raw server error text', () => {
  const cleanup =
    'Sandbox test cleanup failed; inspect the provider before retrying.'
  expect(sandboxRequestFailure(new Error(cleanup))).toEqual({
    status: 'unverified',
    reason: 'cleanupFailed',
  })
  expect(sandboxRequestFailure(new Error(cleanup + ' unsafe'))).toEqual({
    status: 'unverified',
    reason: 'requestFailed',
  })
})

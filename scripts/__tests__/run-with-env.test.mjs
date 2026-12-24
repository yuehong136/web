import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import test from 'node:test'

const script = path.resolve(import.meta.dirname, '../run-with-env.mjs')
const run = (...args) =>
  spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })

test('sets the variables and passes arguments with spaces through', () => {
  const result = run(
    'RUN_WITH_ENV_A=true',
    'RUN_WITH_ENV_B=x=y',
    'node',
    '-p',
    '[process.env.RUN_WITH_ENV_A, process.env.RUN_WITH_ENV_B, process.argv[1]].join()',
    'a b',
  )
  assert.equal(result.stderr, '')
  assert.equal(result.stdout.trim(), 'true,x=y,a b')
  assert.equal(result.status, 0)
})

test('keeps the exit code of the command', () => {
  assert.equal(
    run('RUN_WITH_ENV_A=1', 'node', '-e', 'process.exit(3)').status,
    3,
  )
})

test('fails when no command follows the variables', () => {
  assert.equal(run('RUN_WITH_ENV_A=1').status, 1)
})

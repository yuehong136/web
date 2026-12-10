import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  classifyTestFile,
  createTestInventory,
  discoverTestFiles,
  loadRepositoryTestInventory,
  TEST_LANES,
} from '../test-inventory.mjs'

test('classifies supported source runners into separate lanes', () => {
  assert.deepEqual(
    classifyTestFile('src/example.test.ts', "import test from 'node:test'\n"),
    { file: 'src/example.test.ts', lane: TEST_LANES.SOURCE_NODE },
  )
  assert.deepEqual(
    classifyTestFile('src/example.test.tsx', "import { test } from 'vitest'\n"),
    { file: 'src/example.test.tsx', lane: TEST_LANES.SOURCE_VITEST },
  )
})

test('rejects a test that declares no supported runner', () => {
  const inventory = createTestInventory(
    ['src/unassigned.test.ts'],
    () => 'export {}\n',
  )

  assert.equal(inventory.entries.length, 0)
  assert.deepEqual(inventory.errors, [
    {
      file: 'src/unassigned.test.ts',
      error: 'does not import node:test or vitest',
    },
  ])
})

test('rejects mixed runners and unsupported test roots', () => {
  const inventory = createTestInventory(
    ['src/mixed.test.ts', 'experiments/unowned.test.ts'],
    (file) =>
      file.includes('mixed')
        ? "import test from 'node:test'\nimport { expect } from 'vitest'\n"
        : "import test from 'node:test'\n",
  )

  assert.deepEqual(
    inventory.errors.map(({ file, error }) => ({ file, error })),
    [
      {
        file: 'src/mixed.test.ts',
        error: 'imports both node:test and vitest',
      },
      {
        file: 'experiments/unowned.test.ts',
        error:
          'is outside the supported src, desktop, eslint-rules, or scripts roots',
      },
    ],
  )
})

test('assigns every current repository test to exactly one lane', () => {
  const inventory = loadRepositoryTestInventory(process.cwd())

  assert.equal(inventory.errors.length, 0)
  assert.ok(inventory.entries.length >= 100)
  assert.equal(
    new Set(inventory.entries.map((entry) => entry.file)).size,
    inventory.entries.length,
  )
})

test('leaves out a test deleted in the working tree before the deletion is staged', () => {
  const repository = mkdtempSync(path.join(tmpdir(), 'test-inventory-'))
  try {
    const git = (...args) =>
      execFileSync('git', ['-C', repository, ...args], { stdio: 'pipe' })
    git('init', '--quiet')
    for (const file of ['kept.test.mjs', 'removed.test.mjs', 'new.test.mjs'])
      writeFileSync(path.join(repository, file), "import 'node:test'\n")
    git('add', 'kept.test.mjs', 'removed.test.mjs')
    rmSync(path.join(repository, 'removed.test.mjs'))

    // Tracked and present, and not yet tracked: both are tests to run.
    assert.deepEqual(discoverTestFiles(repository), [
      'kept.test.mjs',
      'new.test.mjs',
    ])
  } finally {
    rmSync(repository, { recursive: true, force: true })
  }
})

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import lintStaged from 'lint-staged'

// A hook that runs this test would hand its own index to the repository below.
for (const name of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GIT_PREFIX'])
  delete process.env[name]

const LINES = 200
const WIDTH = 40

/** Lines of CJK text, three bytes a character, different for each seed. */
const notes = (seed) =>
  Array.from({ length: LINES }, (_, line) =>
    String.fromCodePoint(
      ...Array.from(
        { length: WIDTH },
        (_, column) => 0x4e00 + ((seed * 131 + line * 17 + column * 7) % 2000),
      ),
    ),
  ).join('\n') + '\n'

/**
 * lint-staged reads the diff of what is not staged before and after its tasks
 * and stages every file whose text differs. With tinyexec before 1.4.0 the
 * text was decoded one chunk at a time, so a character cut at the end of a
 * chunk came out differently on each read, and files nobody had staged went
 * into the commit. Text that is not ASCII and a diff longer than one chunk
 * are what it took.
 */
test('the commit hook stages only what it was given', async () => {
  const repository = mkdtempSync(path.join(tmpdir(), 'commit-hook-'))
  const git = (...args) =>
    execFileSync('git', ['-C', repository, ...args], { stdio: 'pipe' })
      .toString()
      .trim()
  const names = (...args) =>
    git(...args)
      .split('\n')
      .filter(Boolean)
  const write = (file, text) => writeFileSync(path.join(repository, file), text)

  try {
    git('init', '--quiet')
    git('config', 'user.name', 'test')
    git('config', 'user.email', 'test@example.invalid')
    git('config', 'core.autocrlf', 'false')
    git('config', 'commit.gpgsign', 'false')
    // A hooks directory that does not exist: no hook of the machine runs here.
    git('config', 'core.hooksPath', path.join(repository, '.git', 'no-hooks'))

    write('staged.txt', 'one\n')
    write('notes-0.md', notes(0))
    write('notes-1.md', notes(1))
    git('add', '.')
    git('commit', '--quiet', '-m', 'base')

    write('staged.txt', 'two\n')
    git('add', 'staged.txt')
    write('notes-0.md', notes(100))
    write('notes-1.md', notes(101))

    const passed = await lintStaged({
      cwd: repository,
      // A task that changes nothing.
      config: { '*.txt': () => 'git --version' },
      quiet: true,
    })

    assert.equal(passed, true)
    assert.deepEqual(names('diff', '--cached', '--name-only'), ['staged.txt'])
    assert.deepEqual(names('diff', '--name-only'), ['notes-0.md', 'notes-1.md'])
    assert.equal(git('stash', 'list'), '')
  } finally {
    rmSync(repository, { recursive: true, force: true })
  }
})

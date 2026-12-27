import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { SHARED_CHUNKS, sharedChunkGroups } from '../vite/shared-chunks.mjs'

const root = path.resolve(import.meta.dirname, '../..')
const modules = SHARED_CHUNKS.flatMap((set) => set.modules)

// A renamed file would leave its set without a word, and become a request
// of its own again.
test('every module of a shared chunk exists, in one set only', () => {
  assert.deepEqual(
    modules.filter((module) => !existsSync(path.join(root, module))),
    [],
  )
  assert.equal(new Set(modules).size, modules.length)
})

test('a set claims its own modules, whichever way the path is written', () => {
  const groups = sharedChunkGroups()
  for (const { name, modules } of SHARED_CHUNKS)
    for (const module of modules)
      for (const id of [
        `C:/web/${module}`,
        `C:\\web\\${module.replaceAll('/', '\\')}`,
      ])
        assert.deepEqual(
          groups.filter(({ test }) => test.test(id)).map((group) => group.name),
          [name],
          id,
        )
  const claimed = (id) => groups.some(({ test }) => test.test(id))
  assert.equal(claimed('/web/src/lib/commands/keyboard.ts'), false)
  assert.equal(claimed('/web/src/api/team.ts.bak'), false)
  assert.equal(claimed('/web/src/api/teamXts'), false)
})

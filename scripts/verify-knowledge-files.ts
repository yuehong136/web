/** Run only against a scratch dataset, root file and empty destination folder. */
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { apiClient, APIError } from '../src/api/client'
import { knowledgeRestConfig } from '../src/api/knowledge-config'

const base = process.env.DATASET_ACCEPTANCE_BASE
const token = process.env.DATASET_ACCEPTANCE_TOKEN
const [dataset, foreign] = JSON.parse(
  process.env.DATASET_ACCEPTANCE_IDS || '[]',
) as string[]
const id = process.env.DATASET_ACCEPTANCE_FILE
const folder = process.env.DATASET_ACCEPTANCE_FOLDER
assert.ok(
  base &&
    token &&
    dataset &&
    foreign &&
    id &&
    folder &&
    dataset !== foreign &&
    id !== folder,
)
knowledgeRestConfig.baseURL = base + '/api'
apiClient.setAuthToken(token)
const { knowledgeFiles: api } = await import('../src/api/knowledge-files')
const root = await api.list()
const initial = root.entries.find((item) => item.id === id)
assert.ok(initial && initial.type !== 'folder')
assert.equal(root.entries.find((item) => item.id === folder)?.type, 'folder')
assert.equal(
  initial.kbs_info.some((item) => item.kb_id === dataset),
  false,
)
const read = async () =>
  (await api.list(folder)).entries.find((item) => item.id === id)
await api.move(id, folder)
try {
  assert.ok(await read())
  const addLink = (datasetId: string) =>
    api.link({ mode: 'add', fileIds: [id], datasetIds: [datasetId] })
  await assert.rejects(
    addLink(foreign),
    (error: unknown) =>
      error instanceof APIError && error.status === 200 && error.code === '102',
  )
  assert.deepEqual((await read())?.kbs_info, initial.kbs_info)
  await addLink(dataset)
  const linked = async () =>
    (await read())?.kbs_info.map((item) => item.kb_id).sort()
  for (let n = 0; n < 40 && !(await linked())?.includes(dataset); n++)
    await wait(125)
  assert.deepEqual(
    await linked(),
    [...initial.kbs_info.map((item) => item.kb_id), dataset].sort(),
  )
} finally {
  await api.move(id, root.folder)
}
assert.equal(await read(), undefined)
assert.ok(
  (await api.list()).entries
    .find((item) => item.id === id)
    ?.kbs_info.some((item) => item.kb_id === dataset),
)
console.log('file move, access denial, additive link and readback verified')

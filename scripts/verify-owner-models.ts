/** Integration probe. Only accepts loopback fixture services. */
import assert from 'node:assert/strict'
import { apiClient, APIError } from '../src/api/client'
import { createModelProvidersAPI } from '../src/api/llm-providers'
import { projectTenantModels } from '../src/api/llm'

const {
  MODEL_ACCEPTANCE_BASE: base,
  MODEL_ACCEPTANCE_TOKEN: token,
  MODEL_ACCEPTANCE_OWNER: owner,
  MODEL_ACCEPTANCE_FOREIGN: foreign,
  MODEL_ACCEPTANCE_ID: id,
  MODEL_ACCEPTANCE_HIDDEN_ID: hidden,
} = process.env
assert.ok(base && token && owner && foreign && id && owner !== foreign)
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname))
const api = createModelProvidersAPI(base)
apiClient.setAuthToken(token)
const personal = await api.models()
assert.ok(!personal.some((row) => row.id === id))
const rows = await api.models(undefined, owner)
assert.ok(rows.some((row) => row.id === id))
assert.ok(
  rows.every(
    (row) =>
      row.tenant_id === owner &&
      row.id !== hidden &&
      row.effective_status === 'active',
  ),
)
assert.ok(
  Object.values(projectTenantModels(rows)).some((provider) =>
    provider.llm.some((model) => model.reference === id && model.available),
  ),
)
await assert.rejects(
  api.models(undefined, foreign),
  (err: unknown) => err instanceof APIError && err.status === 403,
)
console.log(JSON.stringify({ mode: 'owner', status: 'passed' }))

/** Real HTTP consumer for the integrator's registered, isolated application fixture. */
import assert from 'node:assert/strict'
import {
  readFileSync,
  openSync,
  writeSync,
  fsyncSync,
  closeSync,
  constants,
  fstatSync,
} from 'node:fs'
import { apiClient, APIError } from '../src/api/client'
import { createModelProvidersAPI } from '../src/api/llm-providers'
import {
  buildConnectionCandidate,
  buildInstancePayload,
} from '../src/pages/settings/model-providers/components/instance-payload'
import { projectTenantModels } from '../src/api/llm'
import { chatModelSetting } from '../src/lib/chat/model-setting'
import { buildPDFParserOptions } from '../src/lib/knowledge/pdf-parser-options'

interface Descriptor {
  origin: string
  ownerTokenFile: string
  foreignTokenFile: string
  providerKeyFile: string
  providerBaseURLs: string[]
  owners: { ownerId: string; foreignId: string }
  providerName: string
  instanceNames: [string, string]
  modelName: string
  scratchDatabase: string
  readbackFile: string
}
interface OwnerReadback {
  providerName: string
  syncedModelId: string
  survivingInstanceName: string
  deletedInstanceName: string
  modelIds: { surviving: string; deleted: string }
  expected: {
    base_url: string
    region: string
    has_api_key: boolean
    chat_model_id: string
    ocr_model_id: null
  }
}
let phase = 'preflight'
const mode = process.env.I_WEB_ACCEPTANCE_MODE
const descriptorPath = process.env.I_WEB_ACCEPTANCE_DESCRIPTOR
assert.ok(
  descriptorPath && process.env.MULTIRAG_RUN_JOURNAL,
  'Use the registered integrator fixture',
)
const descriptor: Descriptor = JSON.parse(readFileSync(descriptorPath, 'utf8'))
const { providerName, instanceNames, modelName, owners } = descriptor
assert.equal(instanceNames.length, 2)
assert.equal(new Set(instanceNames).size, 2)
assert.equal(descriptor.providerBaseURLs.length, 2)
for (const value of descriptor.providerBaseURLs) {
  const endpoint = new URL(value)
  assert.equal(endpoint.protocol, 'http:')
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname))
}
assert.ok(owners.ownerId && owners.foreignId && descriptor.scratchDatabase)
const origin = new URL(descriptor.origin)
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))
const api = createModelProvidersAPI(descriptor.origin)
const fd = openSync(
  process.env.MULTIRAG_RUN_JOURNAL!,
  constants.O_WRONLY | constants.O_APPEND | (constants.O_NOFOLLOW ?? 0),
)
assert.ok(
  fstatSync(fd).isFile(),
  'The canonical journal must be an existing regular file',
)
const record = (kind: string, data: object) => {
  writeSync(fd, JSON.stringify({ kind, ...data }) + '\n')
  fsyncSync(fd)
}
const token = (path: string) => readFileSync(path, 'utf8').trim()
const denied = async (
  action: () => Promise<unknown>,
  expectedStatus: number,
): Promise<number> => {
  let status = 0
  await assert.rejects(action(), (error: unknown) => {
    assert.ok(error instanceof APIError)
    assert.equal(error.status, expectedStatus)
    status = error.status
    return true
  })
  return status
}
async function owner(): Promise<object> {
  apiClient.setAuthToken(token(descriptor.ownerTokenFile))
  assert.equal(
    (await api.providers()).some((row) => row.name === providerName),
    false,
  )
  phase = 'defaults'
  const before = await api.defaults()
  assert.ok(before.every((row) => !['chat', 'ocr'].includes(row.model_type)))
  const draftName = instanceNames[0] + '-draft'
  const directModelName = `${modelName}/direct`
  const additionalModelName = `${modelName}/additional`
  record('reserve-web-provider-rows', {
    scratchDatabase: descriptor.scratchDatabase,
    ownerId: owners.ownerId,
    providerName,
    instanceNames,
    draftName,
    modelName,
    additionalModels: [
      directModelName,
      additionalModelName,
      'controlled/embedding',
    ],
    providerBaseURLs: descriptor.providerBaseURLs,
    defaults: ['chat', 'ocr'],
  })
  const keys: unknown = JSON.parse(
    readFileSync(descriptor.providerKeyFile, 'utf8'),
  )
  assert.ok(
    Array.isArray(keys) &&
      keys.length === 2 &&
      keys.every((key) => typeof key === 'string' && key.length > 0) &&
      keys[0] !== keys[1],
  )
  for (const [index, name] of instanceNames.entries()) {
    const fields = {
      llm_name: modelName,
      model_type: index === 0 ? ['chat', 'image2text'] : ['chat', 'ocr'],
      max_tokens: 0,
      is_tools: false,
    }
    const candidate = buildConnectionCandidate(
      providerName,
      keys[index],
      descriptor.providerBaseURLs[index],
      fields,
      '',
    )
    const inventory = async () => {
      const providers = await api.providers()
      return {
        providers,
        instances: providers.some((row) => row.name === providerName)
          ? await api.instances(providerName)
          : [],
        models: await api.models(),
        defaults: await api.defaults(),
      }
    }
    const beforeVerification = await inventory()
    phase = 'candidate'
    const verified = await api.verifyConnection(providerName, candidate)
    assert.equal(verified.verified, true)
    assert.equal(verified.model_name, modelName)
    assert.ok(fields.model_type.includes(verified.model_type))
    assert.deepEqual(await inventory(), beforeVerification)
    record('web-connection-inventory-unchanged', {
      ownerId: owners.ownerId,
      providerName,
      instanceName: name,
      representativeModel: verified.model_name,
      capability: verified.model_type,
    })
    const { instance } = buildInstancePayload(
      providerName,
      name,
      keys[index],
      descriptor.providerBaseURLs[index],
      fields,
      '',
    )
    const { instance_name: _identity, ...savedCandidate } = instance
    assert.deepEqual(savedCandidate, candidate)
    phase = 'instance-create'
    await api.createInstance(providerName, instance)
  }
  phase = 'models'
  const models = (await api.models()).filter(
    (row) => row.provider_name === providerName && row.name === modelName,
  )
  assert.equal(models.length, 2)
  const first = models.find((row) => row.instance_name === instanceNames[0])!
  const second = models.find((row) => row.instance_name === instanceNames[1])!
  assert.ok(first && second)
  assert.notEqual(first.id, second.id)
  assert.equal(first.max_tokens, 0)
  const projected = projectTenantModels(models)
  assert.equal(chatModelSetting(projected, first.id).model_type, 'image2text')
  assert.throws(() =>
    chatModelSetting(projected, `${modelName}@${providerName}`),
  )
  assert.ok(
    buildPDFParserOptions(projected).some(
      (row) => row.value === second.id && row.kind === 'ocr',
    ),
  )
  phase = 'instances'
  const instances = await api.instances(providerName)
  assert.equal(instances.length, 2)
  assert.ok(instances.every((row) => !Object.hasOwn(row, 'api_key')))
  phase = 'instance-catalog'
  const presets = await api.instanceCatalog(
    providerName,
    first.instance_id,
    false,
  )
  assert.ok(presets.supports_remote)
  const live = await api.instanceCatalog(providerName, first.instance_id, true)
  assert.ok(!JSON.stringify(live).includes('controlled-provider-one'))
  const chosen = live.items.find(
    (item) => item.model_name === 'controlled/embedding',
  )
  assert.ok(chosen)
  assert.equal(chosen.source, 'remote')
  assert.deepEqual(chosen.model_types, ['embedding'])
  assert.equal(chosen.max_tokens, 4567)
  const { model_name, model_types, max_tokens, is_tools } = chosen
  const selection = {
    version: live.version,
    remote: live.remote,
    models: [{ model_name, model_types, max_tokens, is_tools }],
  }
  const imported = await api.importModels(
    providerName,
    first.instance_id,
    selection,
  )
  assert.equal(imported.added.length, 1)
  assert.deepEqual(imported.added[0].model_types, ['embedding'])
  const replay = await api.importModels(
    providerName,
    first.instance_id,
    selection,
  )
  assert.deepEqual(replay.skipped, [chosen.model_name])
  assert.equal(replay.added.length, 0)
  assert.equal(
    (await api.models()).find((row) => row.name === 'controlled/embedding')?.id,
    imported.added[0].id,
  )
  phase = 'draft-create'
  const draft = await api.createDraft(providerName, draftName)
  phase = 'draft-inventory'
  const reserved = (await api.instances(providerName)).find(
    (row) => row.id === draft.id,
  )
  assert.ok(reserved && reserved.status === 'inactive' && !reserved.has_api_key)
  assert.equal(Object.hasOwn(reserved, 'api_key'), false)
  assert.ok((await api.models()).every((row) => row.instance_id !== draft.id))
  phase = 'draft-delete'
  await api.deleteInstance(providerName, draft.id)
  assert.ok(
    (await api.instances(providerName)).every((row) => row.id !== draft.id),
  )

  phase = 'model-probe'
  const target = await api.verifyInstance(
    providerName,
    first.instance_id,
    first,
  )
  assert.equal(target.model_name, first.name)
  phase = 'model-probe-inventory'
  const verified = await api.models()
  assert.equal(
    verified.find((row) => row.id === first.id)?.extra?.verify,
    'success',
  )
  assert.deepEqual(
    verified.find((row) => row.id === second.id),
    second,
  )
  phase = 'instance-edit'
  await api.updateInstance(providerName, instanceNames[0], {
    api_key: '',
    base_url: 'https://w-edited.invalid',
    region: '',
  })
  const edited = (await api.instances(providerName)).find(
    (row) => row.instance_name === instanceNames[0],
  )!
  assert.equal(edited.has_api_key, true)
  assert.equal(edited.base_url, 'https://w-edited.invalid')
  assert.equal(edited.region, '')
  assert.equal(
    (await api.models()).find((row) => row.id === first.id)?.extra?.verify,
    'unknown',
  )
  phase = 'defaults-set'
  await api.setDefault('chat', first.id)
  await api.setDefault('ocr', second.id)
  assert.equal(
    (await api.defaults()).find((row) => row.model_type === 'ocr')?.model_id,
    second.id,
  )
  const dependencyStatus = await denied(
    () => api.deleteProvider(providerName),
    409,
  )
  assert.equal(dependencyStatus, 409)
  await api.setModelStatus(
    providerName,
    instanceNames[0],
    first.name,
    first.id,
    false,
  )
  assert.equal(
    (await api.models()).find((row) => row.id === first.id)?.effective_status,
    'inactive',
  )
  await denied(() => api.setDefault('chat', first.id), 400)
  await api.setModelStatus(
    providerName,
    instanceNames[0],
    first.name,
    first.id,
    true,
  )
  phase = 'model-add'
  const added = await api.addModel(providerName, instanceNames[0], {
    model_name: directModelName,
    model_types: ['chat'],
    max_tokens: 0,
    is_tools: true,
  })
  phase = 'model-read'
  const direct = (await api.models()).find(
    (row) => row.name === directModelName,
  )
  assert.ok(direct?.is_tools)
  assert.equal(direct.id, added.id)
  phase = 'model-patch'
  const changed = await api.editModel(
    providerName,
    first.instance_id,
    direct.id,
    {
      model_name: direct.name,
      model_types: ['chat', 'image2text'],
      max_tokens: 4096,
      is_tools: false,
    },
  )
  assert.equal(changed.id, direct.id)
  assert.deepEqual(
    (await api.models()).find((row) => row.id === direct.id),
    changed,
  )
  phase = 'model-add-batch'
  const additional = await api.addModel(providerName, first.instance_id, {
    model_name: additionalModelName,
    model_types: ['chat'],
    max_tokens: 0,
    is_tools: false,
  })
  phase = 'model-delete-batch'
  await api.deleteModel(providerName, first.instance_id, [
    directModelName,
    additionalModelName,
  ])
  const afterBatch = await api.models()
  assert.ok(
    afterBatch.every((row) => row.id !== direct.id && row.id !== additional.id),
  )
  assert.ok(afterBatch.some((row) => row.id === first.id))
  assert.deepEqual(
    afterBatch.find((row) => row.id === second.id),
    second,
  )
  phase = 'cleanup-default'
  await api.setDefault('ocr', '')
  await api.deleteInstance(providerName, instanceNames[1])
  assert.equal(
    (await api.instances(providerName)).some(
      (row) => row.instance_name === instanceNames[1],
    ),
    false,
  )
  assert.equal(
    (await api.models()).some((row) => row.id === second.id),
    false,
  )
  return {
    providerName,
    syncedModelId: imported.added[0].id,
    survivingInstanceName: instanceNames[0],
    deletedInstanceName: instanceNames[1],
    modelIds: { surviving: first.id, deleted: second.id },
    expected: {
      base_url: edited.base_url,
      region: '',
      has_api_key: true,
      chat_model_id: first.id,
      ocr_model_id: null,
    },
    dependencyStatus,
    checks: [
      'saved connection discovery and idempotent catalog import',
      'read-only connection verification inventory',
      'atomic instance and custom model creation',
      'same-name opaque instance isolation',
      'opaque model IDs in chat and OCR consumers',
      'legal zero',
      'secret-free inventory',
      'blank credential retention',
      'empty region',
      'default dependency denial',
      'disable and reenable',
      'inactive credential-free draft inventory and deletion',
      'targeted verification, same-name isolation and endpoint invalidation',
      'incremental registration, encoded path edit and scoped batch deletion',
      'unreferenced instance deletion',
    ],
  }
}
async function foreign(): Promise<object> {
  const state: OwnerReadback = JSON.parse(
    readFileSync(descriptor.readbackFile, 'utf8'),
  )
  assert.equal(state.providerName, providerName)
  apiClient.setAuthToken(token(descriptor.foreignTokenFile))
  record('reserve-web-foreign-denials', {
    ownerId: owners.ownerId,
    foreignId: owners.foreignId,
    providerName,
    modelId: state.modelIds.surviving,
  })
  phase = 'foreign-denials'
  const statuses = {
    instances: await denied(() => api.instances(providerName), 404),
    patch: await denied(
      () =>
        api.updateInstance(providerName, state.survivingInstanceName, {
          base_url: 'https://forbidden.invalid',
        }),
      404,
    ),
    default: await denied(
      () => api.setDefault('chat', state.modelIds.surviving),
      404,
    ),
    modelDelete: await denied(
      () =>
        api.deleteModel(providerName, state.survivingInstanceName, modelName),
      404,
    ),
    providerDelete: await denied(() => api.deleteProvider(providerName), 404),
  }
  assert.equal(
    (await api.models()).some((row) => row.id === state.modelIds.surviving),
    false,
  )
  return { statuses, ownerModelsHidden: true }
}
async function cleanup(): Promise<object> {
  const state: OwnerReadback = JSON.parse(
    readFileSync(descriptor.readbackFile, 'utf8'),
  )
  assert.equal(state.providerName, providerName)
  apiClient.setAuthToken(token(descriptor.ownerTokenFile))
  phase = 'cleanup'
  record('reserve-web-provider-cleanup', {
    ownerId: owners.ownerId,
    providerName,
    modelIds: state.modelIds,
  })
  await api.setDefault('chat', '')
  await api.setDefault('ocr', '')
  await api.deleteProvider(providerName)
  assert.equal(
    (await api.providers()).some((row) => row.name === providerName),
    false,
  )
  assert.equal(
    (await api.models()).some((row) =>
      Object.values(state.modelIds).includes(row.id),
    ),
    false,
  )
  assert.ok(
    (await api.defaults()).every(
      (row) => !['chat', 'ocr'].includes(row.model_type),
    ),
  )
  return { providerAbsent: true, modelsAbsent: true, defaultsCleared: true }
}
try {
  assert.ok(['owner', 'foreign', 'cleanup'].includes(mode ?? ''))
  const result = await (mode === 'owner'
    ? owner()
    : mode === 'foreign'
      ? foreign()
      : cleanup())
  console.log(
    JSON.stringify({
      mode,
      status: 'passed',
      layer: 'actual-Web-domain-API-to-HTTP',
      ...result,
      independentSQL: 'integrator-owned',
    }),
  )
} catch (error) {
  console.error(
    JSON.stringify({
      mode,
      phase,
      status: 'failed',
      name: error instanceof Error ? error.name : 'Unknown',
      apiStatus: error instanceof APIError ? error.status : undefined,
      apiCode: error instanceof APIError ? error.code : undefined,
    }),
  )
  process.exitCode = 1
} finally {
  apiClient.setAuthToken(null)
  closeSync(fd)
}

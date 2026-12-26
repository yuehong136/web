import { expect, it, vi } from 'vitest'
import type { ModelInstance } from '@/api/llm-provider-types'
import type { modelProvidersAPI } from '@/api/llm-providers'
import {
  invalidInstanceName,
  planConnections,
  renamePending,
  submitConnections,
  type EditedConnection,
  type NewConnection,
} from '../connection-batch'

const original: ModelInstance = {
  id: '1'.repeat(32),
  provider_id: 'provider-id',
  provider_name: 'Ollama',
  instance_name: 'first',
  base_url: 'http://127.0.0.1:11434',
  region: '',
  has_api_key: true,
  status: 'active',
}

const change: EditedConnection = {
  id: original.id,
  kind: 'update',
  original,
  changes: { instance_name: 'renamed' },
}

function create(name: string, id = 'draft-1'): NewConnection {
  return {
    id,
    kind: 'create',
    input: {
      instance_name: name,
      api_key: '',
      base_url: original.base_url,
      region: '',
      model_ids: [],
      custom_models: [
        {
          model_name: 'first-candidate',
          model_types: ['chat'],
          is_tools: false,
          max_tokens: 4096,
        },
      ],
    },
  }
}

it('normalizes inline edits, releases an old name in order, and skips reverted rows', () => {
  expect(
    planConnections([renamePending(change, ' first ')], [original]),
  ).toEqual({
    steps: [],
  })
  const untrimmed = create(' first ')
  expect(planConnections([change, untrimmed], [original])).toEqual({
    steps: [change, create('first')],
  })
  expect(untrimmed.input.instance_name).toBe(' first ')
  expect(planConnections([untrimmed, change], [original])).toEqual({
    error: { id: untrimmed.id, reason: 'nameTaken' },
  })
  const rotated = { ...change, changes: { api_key: 'new-credential' } }
  expect(
    planConnections([renamePending(rotated, 'first')], [original]),
  ).toEqual({
    steps: [rotated],
  })
  expect(
    planConnections(
      [{ ...change, changes: { clear_api_key: true } }],
      [original],
    ),
  ).toEqual({
    steps: [{ ...change, changes: { clear_api_key: true } }],
  })
})

it('rejects stale edits and collisions with siblings, saved IDs or another draft before writing', () => {
  for (const inventory of [
    [],
    [{ ...original, region: 'other' }],
    [{ ...original, base_url: 'https://other.invalid' }],
    [{ ...original, instance_name: 'new name' }],
    [{ ...original, has_api_key: false }],
    [{ ...original, status: 'inactive' as const }],
  ]) {
    expect(planConnections([create('valid'), change], inventory)).toEqual({
      error: { id: original.id, reason: 'stale' },
    })
  }
  for (const name of [original.instance_name, original.id]) {
    expect(planConnections([create(name)], [original])).toEqual({
      error: { id: 'draft-1', reason: 'nameTaken' },
    })
  }
  expect(
    planConnections([create('same'), create(' same ', 'draft-2')], []),
  ).toEqual({
    error: { id: 'draft-2', reason: 'nameTaken' },
  })
  expect(planConnections([change, create('renamed')], [original])).toEqual({
    error: { id: 'draft-1', reason: 'nameTaken' },
  })
})

it('preflights all names, URL, region and credential whitespace before a valid first change', () => {
  for (const name of [
    '',
    ' ',
    '.',
    '..',
    '@name',
    'a/b',
    'a\u200bb',
    'a\u00a0b',
    '😀'.repeat(129),
  ]) {
    expect(planConnections([change, create(name)], [original])).toEqual({
      error: { id: 'draft-1', reason: 'invalidName' },
    })
  }
  expect(invalidInstanceName('😀'.repeat(128))).toBe(false)
  for (const fields of [
    { base_url: 'plain-text' },
    { base_url: 'ftp://fixture.invalid' },
    { base_url: 'https://name@fixture.invalid' },
    { base_url: 'https://fixture.invalid#hash' },
    { base_url: 'https://[' },
    { region: 'r'.repeat(129) },
    { api_key: ' extra space ' },
  ]) {
    const draft = create('next')
    Object.assign(draft.input, fields)
    expect(planConnections([change, draft], [original])).toEqual({
      error: { id: draft.id, reason: 'invalidConfig' },
    })
  }
})

const api = () => ({
  createInstance: vi
    .fn<typeof modelProvidersAPI.createInstance>()
    .mockImplementation(async (_provider, input) => ({
      ...original,
      id: '2'.repeat(32),
      instance_name: input.instance_name,
      status: 'active' as const,
    })),
  updateInstance: vi
    .fn<typeof modelProvidersAPI.updateInstance>()
    .mockResolvedValue(true),
})

it('stops after the first failure, retaining only that draft and the unattempted tail for a retry', async () => {
  const request = api()
  request.createInstance
    .mockResolvedValueOnce({
      ...original,
      instance_name: 'second',
      status: 'active',
    })
    .mockRejectedValueOnce(new Error('failed'))
  const { signal } = new AbortController()
  const second = create('second')
  const third = create('third', 'draft-2')
  const fourth = create('fourth', 'draft-3')
  let pending = [change, second, third, fourth]
  const send = () =>
    submitConnections(
      request,
      'Ollama',
      pending,
      () => true,
      (id) => {
        pending = pending.filter((item) => item.id !== id)
      },
      signal,
    )
  await expect(send()).rejects.toThrow('failed')
  expect(pending).toEqual([third, fourth])
  expect(request.createInstance).toHaveBeenCalledTimes(2)
  expect(request.updateInstance).toHaveBeenCalledWith('Ollama', original.id, {
    instance_name: 'renamed',
  })
  await expect(send()).resolves.toMatchObject({ instance_name: 'fourth' })
  expect(request.updateInstance).toHaveBeenCalledTimes(1)
  expect(
    request.createInstance.mock.calls.map(([, body]) => body.instance_name),
  ).toEqual(['second', 'third', 'third', 'fourth'])
  expect(request.createInstance.mock.calls[0]).toEqual([
    'Ollama',
    second.input,
    signal,
  ])
  expect(pending).toEqual([])
})

it('checks ownership both before dispatch and after each response and stops on workspace unmount', async () => {
  const request = api()
  const controller = new AbortController()
  let current = false
  const saved = vi.fn()
  const send = () =>
    submitConnections(
      request,
      'Ollama',
      [change, create('new')],
      () => current,
      saved,
      controller.signal,
    )
  await expect(send()).rejects.toMatchObject({ name: 'AbortError' })
  expect(request.updateInstance).not.toHaveBeenCalled()
  current = true
  request.updateInstance.mockImplementationOnce(async () => {
    current = false
  })
  await expect(send()).rejects.toMatchObject({ name: 'AbortError' })
  expect(saved).not.toHaveBeenCalled()
  current = true
  saved.mockImplementationOnce(() => controller.abort())
  await expect(send()).rejects.toMatchObject({ name: 'AbortError' })
  expect(saved).toHaveBeenCalledExactlyOnceWith(original.id)
  expect(request.createInstance).not.toHaveBeenCalled()
})

import { expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { newId } from '@/api/creative'
import {
  firstPending,
  isActive,
  sceneRunSchema,
  sceneRuns,
  voiceNames,
  type Selection,
} from '@/api/creative-runs'
import { audio, rev, space } from './studio-fixtures'

it('retains the request ID through preflight and binds resume to the checkpoint epoch', async () => {
  const key = newId(),
    [first, second] = [newId(), newId()]
  const selection: Selection = {
    revision_id: rev.id,
    mode: 'script',
    voice: null,
    language: 'zh',
    model_id: newId(),
    fields: ['roles'],
    targets: [first, second],
  }
  const plan = {
    proof: 'd'.repeat(64),
    model: 'creative',
    dispatches: 0,
    steps: selection.targets.map((target_id) => ({
      target_id,
      scene_id: target_id,
      clip_id: newId(),
      state: 'pending',
      samples: 48000,
      estimate_micros: null,
      cached: false,
    })),
  }
  const response = sceneRunSchema.parse({
    ...plan,
    selection,
    id: newId(),
    state: 'queued',
    epoch: 1,
    revision_id: rev.id,
    until: 1,
    updated_at: rev.created_at,
    created_at: rev.created_at,
  })
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce(plan)
    .mockResolvedValue(response)
  try {
    const offer = await sceneRuns.quote(space.pid, selection, key)
    const run = await sceneRuns.start(space.pid, offer, 1)
    expect(isActive(run)).toBe(true)
    expect(post.mock.calls[1][1]).toEqual({
      selection,
      calls: 1,
      count: 1,
      proof: plan.proof,
    })
    for (const call of post.mock.calls.slice(0, 2))
      expect(call[2]?.headers).toMatchObject({
        'Idempotency-Key': key,
        'If-Match': '"' + rev.id + '"',
      })
    run.steps[0].state = 'uncertain'
    run.state = 'paused'
    expect(firstPending(run)).toBe(1)
    expect(isActive(run)).toBe(false)
    await sceneRuns.control(space.pid, run, 'resume', newId(), 1)
    expect(post.mock.calls[2][1]).toEqual({
      epoch: 1,
      action: 'resume',
      approval: { calls: 1, count: 1, proof: plan.proof },
    })
  } finally {
    post.mockRestore()
  }
})
it('cannot turn extra prompt or unverified voice data into a scene selection', async () => {
  const post = vi.spyOn(apiClient, 'post')
  try {
    await expect(
      sceneRuns.quote(
        space.pid,
        {
          revision_id: rev.id,
          mode: 'voice',
          voice: 'alloy',
          language: 'en',
          model_id: newId(),
          fields: [],
          targets: [newId()],
          extra: 'ignored',
        } as Selection,
        newId(),
      ),
    ).rejects.toThrow()
    expect(post).not.toHaveBeenCalled()
  } finally {
    post.mockRestore()
  }
})
it('shows runs in a voice that is gone and never asks for one again', async () => {
  const selection = {
    revision_id: rev.id,
    mode: 'voice',
    voice: 'nova',
    language: 'zh',
    model_id: newId(),
    fields: [],
    targets: [newId()],
  }
  const run = {
    id: newId(),
    selection,
    revision_id: rev.id,
    model: 'tts-1',
    proof: 'd'.repeat(64),
    state: 'complete',
    epoch: 1,
    until: 1,
    created_at: rev.created_at,
    updated_at: rev.created_at,
    steps: [
      {
        target_id: selection.targets[0],
        scene_id: newId(),
        clip_id: newId(),
        state: 'ready',
        samples: 48000,
        characters: 5,
        estimate_micros: 75,
        cached: false,
        asset_id: audio.id,
      },
    ],
  }
  const past = {
    ...run,
    number: 1,
    mode: 'voice',
    voice: 'nova',
    ready: 1,
    total: 1,
    uncertain: 0,
  }
  const get = vi
    .spyOn(apiClient, 'get')
    .mockResolvedValueOnce({ items: [run], assets: [audio] })
    .mockResolvedValueOnce({ items: [past], next: null })
  const post = vi.spyOn(apiClient, 'post')
  try {
    const { items, assets } = await sceneRuns.recent(space.pid, rev.branch_id)
    expect(items[0].selection.voice).toBe('nova')
    expect(assets[0].id).toBe(items[0].steps[0].asset_id)
    const history = await sceneRuns.history(space.pid, rev.branch_id, {})
    expect(history.items[0].voice).toBe('nova')
    await expect(
      sceneRuns.quote(space.pid, selection as unknown as Selection, newId()),
    ).rejects.toThrow()
    expect(post).not.toHaveBeenCalled()
    expect(voiceNames).not.toContain('nova')
  } finally {
    get.mockRestore()
    post.mockRestore()
  }
})

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { Input } from '@/components/ui/input'
import { experience, type SkillComparison } from '@/api/creative-experience'
import type { SkillCard, SkillRequest } from '@/api/creative-recipes'
import {
  CompareTools,
  proofReference,
  sameVersion,
  useComparison,
  type Comparison,
} from '../skill-comparison'

vi.mock('../session', () => ({
  useSession: () => ({
    pid: 'studio',
    data: {
      revision: { document: { format: 'wide', board: { format: 'square' } } },
    },
  }),
  useDesk: (read: (state: { directing: boolean }) => boolean) =>
    read({ directing: true }),
}))

const card: SkillCard = {
  id: 'two',
  series_id: 'chapter',
  number: 2,
  mine: true,
  binding: null,
  visibility: 'private',
  created_at: '2026-12-21T12:00:00Z',
  package: {
    schema_version: 'cairvo-skill/1',
    title: '章标题',
    recipe: { tool: 'title/1', patterns: ['章 · {text}', '序 · {text}'] },
  },
}
const request: SkillRequest = {
  revision_id: 'main',
  target_id: 'opening',
  model_id: null,
  language: 'zh',
  start: 0,
  end: 72,
  frame: 0,
  skill: {
    source: card.id,
    controls: { strength: 100, mirror: false, reverse: false },
    value: '岚',
  },
}
const plan = {
  keys: [],
  titles: ['章 · 岚', '序 · 岚'],
  fits: true,
  error: undefined,
  caption: '章 · 岚',
}
const result: SkillComparison = {
  revision_id: 'main',
  target_id: 'opening',
  crop: 500,
  start: 0,
  end: 72,
  dispatches: 0,
  format: 'square',
  outcomes: {},
  current: {
    id: 'two',
    number: 2,
    digest: 'b'.repeat(64),
    captions: plan.titles,
    keys: [],
  },
  previous: {
    id: 'one',
    number: 1,
    digest: 'a'.repeat(64),
    captions: ['<img>岚'],
    keys: [],
  },
}

it('binds a comparison to the cut, clip, inputs and generated curves', () => {
  const target = { card, plan, request, format: 'square' as const }
  expect(sameVersion(target, structuredClone(target))).toBe(true)
  for (const delta of [
    { crop: 838 },
    { end: 60 },
    { target_id: 'other' },
    { revision_id: 'edit' },
    { skill: { ...request.skill, value: '起势' } },
  ]) {
    expect(
      sameVersion(target, { ...target, request: { ...request, ...delta } }),
    ).toBe(false)
  }
  expect(
    sameVersion(target, { ...target, card: { ...card, id: 'another' } }),
  ).toBe(false)
  expect(
    sameVersion(target, { ...target, plan: { ...plan, titles: ['other'] } }),
  ).toBe(false)
  expect(sameVersion(target, { ...target, format: 'wide' })).toBe(false)
  expect(proofReference(result, 0)?.plan.caption).toBe('<img>岚')
  expect(proofReference(result, 1)).toBeUndefined()
  expect(
    proofReference(
      {
        ...result,
        previous: {
          id: 'one',
          number: 1,
          digest: 'a'.repeat(64),
          problem: 'skill_collision',
        },
      },
      0,
    ),
  ).toBeUndefined()
})

it('ignores a late comparison and returns from hold on blur, input and dialog boundaries without dispatch', async () => {
  const client = new QueryClient()
  const pending = Promise.withResolvers<SkillComparison>()
  const compare = vi
    .spyOn(experience, 'compare')
    .mockImplementationOnce(() => pending.promise)
    .mockResolvedValue(result)
  let check!: Comparison
  function Fixture({ target }: { target: string }) {
    check = useComparison(card, { ...request, target_id: target }, plan, 0)
    return (
      <>
        <Input />
        <CompareTools check={check} busy={false} />
      </>
    )
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const render = (target: string) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Fixture target={target} />
        </QueryClientProvider>,
      ),
    )
  const tick = () => new Promise<void>((r) => setTimeout(r, 5))
  try {
    await render('opening')
    await act(async () => check.start())
    await render('other')
    await act(async () => {
      pending.resolve(result)
      await pending.promise
      await tick()
    })
    expect(check.screen).toBeUndefined()
    expect(check.pending).toBe(false)
    await render('opening')
    expect(check.screen).toBeUndefined()
    await act(async () => {
      check.start()
      await tick()
    })
    expect(check.screen?.mode).toBe('preview')
    const key = (
      where: Element,
      type = 'keydown',
      init: KeyboardEventInit = {},
    ) =>
      act(async () => {
        where.dispatchEvent(
          new KeyboardEvent(type, {
            bubbles: true,
            cancelable: true,
            key: '\\',
            ...init,
          }),
        )
      })
    const input = host.querySelector('input')!
    await key(input)
    await key(host, 'keydown', { isComposing: true })
    await key(host, 'keydown', { ctrlKey: true })
    expect(check.peeking).toBe(false)
    input.setAttribute('role', 'dialog')
    await key(host)
    expect(check.peeking).toBe(false)
    input.removeAttribute('role')
    await key(host)
    expect(check.screen?.mode).toBe('reference')
    expect(check.screen?.readOnly).toBe(true)
    expect(host.querySelector('.xp-sample')?.textContent).toBe('<img>岚')
    expect(host.querySelector('img')).toBeNull()
    expect(host.querySelector('[aria-current=true]')?.textContent).toContain(
      'v1',
    )
    await act(async () => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(check.screen?.mode).toBe('preview')
    await act(async () => check.screen?.change('reference'))
    const button = host.querySelector('.xp-blink')!
    await key(button, 'keydown', { key: ' ' })
    expect(check.screen?.mode).toBe('preview')
    expect(check.screen?.readOnly).toBe(true)
    await key(button, 'keyup', { key: ' ' })
    expect(check.screen?.mode).toBe('reference')
    await act(async () => check.close())
    expect(check.screen).toBeUndefined()
    expect(compare).toHaveBeenCalledTimes(2)
    compare.mockResolvedValueOnce({
      ...result,
      current: { ...result.current, captions: ['drift'] },
    })
    await act(async () => {
      check.start()
      await tick()
    })
    expect(check.error?.message).toBe('skill_changed')
    expect(check.screen).toBeUndefined()
  } finally {
    await act(async () => root.unmount())
    compare.mockRestore()
    client.clear()
    host.remove()
    vi.unstubAllGlobals()
  }
})

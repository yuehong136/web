import { expect, it } from 'vitest'
import type { GatewayCatalogModel } from '@/api/model-gateway'
import {
  answerOf,
  routeDrafts,
  routeMatches,
  routeProblems,
  routesOf,
} from '../model-routes'

const model = (
  names: string[],
  extra: Partial<GatewayCatalogModel> = {},
): GatewayCatalogModel =>
  ({
    call_name: names[0],
    names,
    enabled: true,
    ...extra,
  }) as GatewayCatalogModel

it('matches like the server: * is any run of characters, case is ignored', () => {
  expect(routeMatches('claude-*', 'claude-opus-5-5')).toBe(true)
  expect(routeMatches('claude-*', 'Claude-Opus-5-5')).toBe(true)
  expect(routeMatches('claude-*', 'anthropic/claude-opus')).toBe(false)
  expect(routeMatches('*opus*', 'claude-opus-5-5')).toBe(true)
  expect(routeMatches('*', 'anything/at:all')).toBe(true)
  expect(routeMatches('gpt-5', 'gpt-5')).toBe(true)
  expect(routeMatches('gpt-5', 'gpt-5-codex')).toBe(false)
  // Everything but * is itself: a dot is a dot, the "[1m]" mark is literal.
  expect(routeMatches('gpt-5.1', 'gpt-5x1')).toBe(false)
  expect(routeMatches('claude-*[1m]', 'claude-opus-5-5[1m]')).toBe(true)
  expect(routeMatches('claude-*[1m]', 'claude-opus-5-5m')).toBe(false)
})

it('keeps the rules as the server stores them, in order and trimmed', () => {
  const drafts = routeDrafts([
    { pattern: 'claude-opus*', model: 'qwen-max' },
    { pattern: 'claude-*', model: 'qwen-flash' },
  ])
  expect(drafts.map((draft) => draft.id)).toEqual([0, 1])
  drafts[1].pattern = '  claude-*  '
  expect(routesOf(drafts.reverse())).toEqual([
    { pattern: 'claude-*', model: 'qwen-flash' },
    { pattern: 'claude-opus*', model: 'qwen-max' },
  ])
  expect(routeDrafts()).toEqual([])
})

it('names what keeps a rule from being saved', () => {
  const problems = routeProblems([
    { id: 1, pattern: 'claude-*', model: 'qwen-max' },
    { id: 2, pattern: 'Claude-*', model: 'qwen-flash' },
    { id: 3, pattern: 'has space', model: 'qwen-max' },
    { id: 4, pattern: '', model: 'qwen-max' },
    { id: 5, pattern: '-leading', model: 'qwen-max' },
    { id: 6, pattern: 'gpt-*', model: '' },
    { id: 7, pattern: '*', model: 'qwen-max' },
    { id: 8, pattern: `a${'b'.repeat(128)}`, model: 'qwen-max' },
  ])
  expect(Object.fromEntries(problems)).toEqual({
    2: 'duplicate',
    3: 'pattern',
    4: 'pattern',
    5: 'pattern',
    6: 'model',
    8: 'pattern',
  })
})

it('lets a real call name win, then takes the first rule that matches', () => {
  const models = [
    model(['qwen-max', 'Tongyi-Qianwen/qwen-max']),
    model(['claude-haiku'], { enabled: false }),
  ]
  const routes = [
    { pattern: 'claude-opus*', model: 'qwen-max' },
    { pattern: 'claude-*', model: 'qwen-flash' },
    { pattern: 'qwen-*', model: 'other' },
  ]
  expect(answerOf('claude-opus-5-5', models, routes)).toEqual({
    kind: 'route',
    pattern: 'claude-opus*',
    model: 'qwen-max',
  })
  expect(answerOf('claude-sonnet-5', models, routes)).toMatchObject({
    pattern: 'claude-*',
    model: 'qwen-flash',
  })
  // A name of an open model is never routed away from it.
  expect(answerOf('Tongyi-Qianwen/qwen-max', models, routes)).toEqual({
    kind: 'model',
    model: 'Tongyi-Qianwen/qwen-max',
  })
  // A closed model is no model to a caller, so its name goes by the rules.
  expect(answerOf('claude-haiku', models, routes)).toMatchObject({
    kind: 'route',
    model: 'qwen-flash',
  })
  expect(answerOf('gemini-pro', models, routes)).toEqual({ kind: 'none' })
})

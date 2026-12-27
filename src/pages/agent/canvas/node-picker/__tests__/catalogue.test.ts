import lowerFirst from 'lodash/lowerFirst.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import i18n, { setProductLanguage } from '@/locales/i18n'
import { Operator } from '../../../constant'
import { fixedChunkers } from '../../../constant/fixed-chunkers'
import { OPERATOR_KEYWORDS } from '@/locales/operator-keywords'
import { getOperatorDefinition } from '../../../operators/registry'
import { agentGroups, pipelineGroups } from '../catalogue'
import { searchOperators } from '../search'

const COMPONENTS = [
  'parser',
  'Tokenizer',
  'compiler',
  'extractor',
  'tokenchunker',
  'titlechunker',
  ...fixedChunkers,
]
const pipeline = (extra: Partial<Parameters<typeof pipelineGroups>[0]> = {}) =>
  pipelineGroups({ components: COMPONENTS, present: new Set(), ...extra })
const operators = (groups: { operators: Operator[] }[]) =>
  groups.flatMap((group) => group.operators)

/** The list as the picker shows it in the current language. */
const listed = (groups = [...agentGroups(Operator.Loop), ...pipeline()]) =>
  groups.map(({ id, operators }) => ({
    id,
    items: operators.map((operator) => {
      const definition = getOperatorDefinition(operator)
      return {
        operator,
        name: i18n.t(
          definition?.nameKey ?? `flow.${lowerFirst(operator)}`,
          operator,
        ),
        defaultName: definition?.defaultName,
        description: '',
        keywords: OPERATOR_KEYWORDS[operator],
      }
    }),
  }))
const find = (query: string) =>
  searchOperators(listed(), query)
    .flatMap(({ items }) => items)
    .map(({ operator }) => operator)

describe('what can be added', () => {
  it('offers ExitLoop only inside a loop', () => {
    expect(operators(agentGroups())).not.toContain(Operator.ExitLoop)
    expect(operators(agentGroups(Operator.Iteration))).not.toContain(
      Operator.ExitLoop,
    )
    expect(operators(agentGroups(Operator.Loop))).toContain(Operator.ExitLoop)
  })

  it('follows the backend catalogue in either spelling', () => {
    expect(operators(pipeline())).toEqual([
      Operator.Parser,
      Operator.Tokenizer,
      Operator.Compiler,
      Operator.Extractor,
      Operator.TokenChunker,
      Operator.TitleChunker,
      ...fixedChunkers,
    ])
    expect(pipeline({ components: ['File', 'PARSER', 'Unknown'] })).toEqual([
      { id: 'steps', operators: [Operator.Parser] },
    ])
  })

  it('allows compilers on separate branches but not in direct succession', () => {
    const present = new Set([Operator.Compiler])
    expect(
      operators(pipeline({ source: Operator.Compiler, present })),
    ).not.toContain(Operator.Compiler)
    expect(
      operators(pipeline({ source: Operator.Extractor, present })),
    ).toContain(Operator.Compiler)
  })

  it('holds back a second singleton, and chunkers where they cannot go', () => {
    const present = new Set([Operator.Parser, Operator.TokenChunker])
    const left = operators(pipeline({ present }))
    expect(left).not.toContain(Operator.Parser)
    expect(left).not.toContain(Operator.TokenChunker)
    expect(left).toContain(Operator.Tokenizer)
    for (const source of [Operator.Extractor, Operator.Compiler])
      expect(pipeline({ source }).map(({ id }) => id)).toEqual(['steps'])
  })
})

describe('search', () => {
  /** Chinese and English names of every operator, whatever the interface. */
  const names: Record<string, Map<Operator, string>> = {}
  beforeAll(async () => {
    for (const language of ['zh-CN', 'en-US'] as const) {
      await setProductLanguage(language)
      names[language] = new Map(
        listed().flatMap(({ items }) =>
          items.map(({ operator, name }) => [operator, name] as const),
        ),
      )
    }
  })
  afterAll(() => setProductLanguage('zh-CN'))

  it.each(['zh-CN', 'en-US'] as const)(
    'finds every operator by both of its names in %s',
    async (language) => {
      await setProductLanguage(language)
      const missed = Object.values(names).flatMap((byOperator) =>
        [...byOperator].filter(
          ([operator, name]) => !find(name).includes(operator),
        ),
      )
      expect(missed).toEqual([])
    },
  )

  it('knows other words for the same thing, in any case and width', () => {
    expect(find('api')).toContain(Operator.Invoke)
    expect(find('ＨＴＴＰ')[0]).toBe(Operator.Invoke)
    expect(find('python')[0]).toBe(Operator.Code)
    expect(find('没有这种节点')).toEqual([])
  })

  it('puts names before aliases and descriptions, then what fits', () => {
    const item = (operator: string, extra: object = {}) => ({
      operator: operator as Operator,
      name: operator,
      description: '',
      ...extra,
    })
    const groups = [
      { id: 'a', items: [item('Mail', { description: 'uses code' })] },
      {
        id: 'b',
        items: [
          item('Script', { keywords: ['code'] }),
          item('Code', { blocked: 'not here' }),
          item('Code runner'),
          item('Code reader', { blocked: 'not here' }),
          item('Code writer'),
        ],
      },
      { id: 'c', items: [item('Other')] },
    ]
    expect(
      searchOperators(groups, ' code ').map(({ id, items }) => [
        id,
        ...items.map(({ name }) => name),
      ]),
    ).toEqual([
      ['b', 'Code', 'Script', 'Code runner', 'Code writer', 'Code reader'],
      ['a', 'Mail'],
    ])
    expect(searchOperators(groups, 'runner code')).toHaveLength(1)
    expect(searchOperators(groups, '  ')).toBe(groups)
  })
})

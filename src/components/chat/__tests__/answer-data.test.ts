import { expect, it } from 'vitest'
import { classifyTable, sharesScale, validDate } from '../answer-data'

it('keeps units separate and negative values signed', () => {
  const result = classifyTable([
    ['Round', 'Latency', 'Rate', 'Change'],
    ['A', '1,000 ms', '80%', '-2'],
    ['B', '840 ms', '91％', '0'],
    ['C', '765 ms', '82%', '4'],
  ])
  expect(result?.views).toEqual(['chart'])
  expect(result?.series.map((s) => s.values)).toEqual([
    [1000, 840, 765],
    [80, 91, 82],
    [-2, 0, 4],
  ])
})
it('never infers values from partial, mixed or malformed columns', () => {
  for (const bad of [
    '1 s',
    '',
    '1.2.4 ms',
    '1e99 ms',
    '1,1 ms',
    '01 ms',
    'N/A',
    '2px',
  ]) {
    expect(
      classifyTable([
        ['Round', 'Cost'],
        ['A', '3 ms'],
        ['B', '7 ms'],
        ['C', bad],
      ]),
    ).toBeNull()
  }
  expect(
    classifyTable([
      ['Key', 'ID'],
      ['a', '1'],
      ['b', '2'],
      ['c', '3'],
    ]),
  ).toBeNull()
  expect(
    classifyTable([
      ['Key', 'Cost'],
      ['a', '0'],
      ['a', '1'],
      ['b', '2'],
    ]),
  ).toBeNull()
})
it('identifies milestones, checks dates and handles plans as columns or rows', () => {
  expect(validDate('2026-02-29')).toBe(false)
  expect(validDate('2024年2月29日')).toBe(true)
  expect(
    classifyTable([
      ['Date', 'Event'],
      ['2026-01-01', 'Test'],
      ['2026-02-01', 'Launch'],
    ])?.views,
  ).toEqual(['timeline'])
  const result = classifyTable([
    ['Feature', 'A', 'B'],
    ['Cost', '10', '20'],
    ['Area', 'East', 'West'],
  ])
  expect(result?.rows).toEqual([
    ['A', '10', 'East'],
    ['B', '20', 'West'],
  ])
  expect(result?.views).toEqual(['cards', 'chart'])
  expect(
    classifyTable([['方案', '成本', '区域'], ...result!.rows])?.views,
  ).toEqual(['cards', 'chart'])
})

const compared = (headers: string[], cells: string[]) => {
  const data = classifyTable([
    headers,
    ...['A', 'B', 'C'].map((name) => [name, ...cells]),
  ])
  return data !== null && sharesScale(data)
}
it.each([
  // The unit is in every cell.
  [
    ['城市', '标准', '实际'],
    ['500 元', '620 元'],
  ],
  [
    ['Round', 'Recall', 'Accuracy'],
    ['70%', '98％'],
  ],
  // The headers name the unit.
  [
    ['城市', '2024 标准（元/晚）', '2025 标准(元/晚)'],
    ['500', '550'],
  ],
  [
    ['Region', 'Plan ($K)', 'Actual ($K)'],
    ['500', '550'],
  ],
  [
    ['城市', '计划（元）', '实际（元）'],
    ['12万', '4800万'],
  ],
  // One measure over time.
  [
    ['城市', '2024', '2025年', '2026-01'],
    ['500', '550', '600'],
  ],
])('compares the columns of %j', (headers, cells) => {
  expect(compared(headers, cells)).toBe(true)
})
it.each([
  // People and revenue: numbers without a unit are not the same unit.
  [
    ['部门', '人数', '销售额'],
    ['12', '4800'],
  ],
  [
    ['部门', '人数', '销售额（万元）'],
    ['12', '4800'],
  ],
  [
    ['部门', '人数（人）', '销售额（万元）'],
    ['12', '4800'],
  ],
  // So many of what?
  [
    ['城市', '用户', '收入'],
    ['12万', '4800万'],
  ],
  // A year or a remark in brackets is no unit.
  [
    ['部门', '人数（2026）', '销售额（2026）'],
    ['12', '4800'],
  ],
  [
    ['Team', 'Headcount (avg)', 'Revenue (avg)'],
    ['12', '4800'],
  ],
  [
    ['Round', 'Latency', 'Rate'],
    ['765 ms', '82%'],
  ],
  // One column that differs keeps all of them apart.
  [
    ['城市', '2024', '2025', '增长'],
    ['500 元', '550 元', '10%'],
  ],
  [['Round', 'Recall'], ['70%']],
])('does not put the columns of %j on one scale', (headers, cells) => {
  expect(compared(headers, cells)).toBe(false)
})

import { describe, expect, it } from 'vitest'
import { findQuote, findRows, foldText, indexText } from '../quote-anchor'

const found = (document: string, quote: string) => {
  const folded = foldText(document)
  return findQuote(folded.text, quote).map((match) =>
    match.map(({ start, end }) =>
      document.slice(folded.offsets[start], folded.offsets[end - 1] + 1),
    ),
  )
}

describe('findQuote', () => {
  it('looks past line breaks, width, case and punctuation', () => {
    expect(
      found(
        '前言。Ｐ95 延迟为 42 毫秒，\n  写入吞吐稳定。结尾',
        'p95延迟为42毫秒,写入吞吐稳定',
      ),
    ).toEqual([['Ｐ95 延迟为 42 毫秒，\n  写入吞吐稳定']])
  })

  it('reports every place a repeated passage stands', () => {
    const line = '指标按周统计，口径不变。'
    expect(found(`${line}正文${line}正文${line}`, line)).toHaveLength(3)
  })

  it('refuses a passage too short to name a place', () => {
    expect(found('目录 目录 结论', '目录')).toEqual([])
  })

  it('finds rendered Markdown and tables by what the reader sees', () => {
    const rendered =
      '第一节\n制度文档过期是转人工的主要原因。\n指标 数值 忠实度 0.93\n第二节'
    expect(
      found(
        rendered,
        '制度文档**过期**是转人工的[主要原因](https://example.com/a)。\n<table><tr><th>指标</th><th>数值</th></tr><tr><td>忠实度</td><td>0.93</td></tr></table>',
      ),
    ).toEqual([['制度文档过期是转人工的主要原因。\n指标 数值 忠实度 0.93']])
  })

  it('reads entities as characters and never as markup', () => {
    expect(
      found('比较 A &lt; B 的结果', '比较 A &amp;lt; B 的结果'),
    ).toHaveLength(1)
    expect(
      found('脚本 onerror alert 示例', '脚本 onerror&nbsp;alert 示例'),
    ).toHaveLength(1)
  })

  it('gathers the sentences of a passage the parser altered', () => {
    const [match] = found(
      '第三章 结论。检索质量取决于切片边界和重排阶段。图 3：略。先测召回再调生成的团队结果更稳定。第四章',
      '第三章 结论\n检索质量取决于切片边界和重排阶段。先测召回再调生成的团队结果更稳定。',
    )
    expect(match).toEqual([
      '检索质量取决于切片边界和重排阶段',
      '先测召回再调生成的团队结果更稳定',
    ])
  })

  it('does not guess when little of the passage is there', () => {
    const passage =
      '检索质量取决于切片边界和重排阶段。先测召回再调生成的团队结果更稳定。向量维度越高并不代表效果越好。'
    expect(found('只提到检索质量取决于切片边界和重排阶段。', passage)).toEqual(
      [],
    )
    expect(found('完全无关的另一份文档内容', passage)).toEqual([])
    expect(found('', passage)).toEqual([])
  })
})

describe('indexText', () => {
  it('leads back to the text nodes, without what lies between them', () => {
    const root = new DOMParser().parseFromString(
      '<div><style>.x{}</style><p>前文。<b>制度文档</b>已经过期，</p><footer>第 1 页</footer><p>需要更新。</p></div>',
      'text/html',
    ).body
    const index = indexText(root, 'style, footer')
    const [match] = findQuote(index.text, '制度文档已经过期，需要更新')
    expect(index.toRanges(match).map(String)).toEqual([
      '制度文档',
      '已经过期',
      '需要更新',
    ])
    expect(index.text).not.toContain('x')
  })

  it('keeps whole characters outside the basic plane', () => {
    const root = document.createElement('p')
    root.textContent = '姓名𠮷野家餐厅𠮷'
    const index = indexText(root)
    const [match] = findQuote(index.text, '𠮷野家餐厅𠮷')
    expect(index.toRanges(match).map(String)).toEqual(['𠮷野家餐厅𠮷'])
  })
})

describe('findRows', () => {
  const rows = [
    ['u_1', '2026-11-01', '12.50', 'CN'],
    ['u_2', '2026-11-02', '13.00', ''],
    ['u_3', '2026-11-03', '14.10', 'EU'],
    ['', '', '', ''],
  ]

  it('recognises rows from the parser’s column lines', () => {
    expect(
      findRows(
        rows,
        'id：u_2; date：2026-11-02; amount：13.0 ——表.csv\nid：u_3; date：2026-11-03; amount：14.1; region：EU ——表.csv',
      ),
    ).toEqual([1, 2])
  })

  it('recognises rows of an HTML table', () => {
    expect(
      findRows(
        rows,
        '<table><tr><td>u_1</td><td>2026-11-01</td><td>12.5</td><td>CN</td></tr></table>',
      ),
    ).toEqual([0])
  })

  it('marks nothing for a line that fits many rows or none', () => {
    const same = Array.from({ length: 6 }, () => ['状态', '已完成处理'])
    expect(findRows(same, '列：状态; 值：已完成处理')).toEqual([])
    expect(findRows(rows, 'id：u_9; date：2027-01-01')).toEqual([])
  })
})

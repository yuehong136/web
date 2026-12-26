import { Children, isValidElement, type ReactNode } from 'react'
import type { TableRows } from './table-data'

export type Series = { column: number; values: number[]; unit: string }
export type DataView = 'chart' | 'cards' | 'timeline'
export interface AnswerData {
  headers: string[]
  rows: TableRows
  series: Series[]
  views: DataView[]
}

// Inspect the already sanitized tree. Never flatten an interactive cell,
// discard a citation, or interpret strings from code as data.
function childrenOf(node: ReactNode, tag: string) {
  if (
    !isValidElement<{
      children: ReactNode
      colSpan?: number
      rowSpan?: number
    }>(node) ||
    node.type !== tag ||
    node.props.colSpan ||
    node.props.rowSpan
  )
    return
  return Children.toArray(node.props.children).filter(
    (item) => typeof item !== 'string' || item.trim(),
  )
}
function text(node: ReactNode, depth = 0): string | null {
  if (typeof node === 'string') return node
  if (
    depth > 4 ||
    !isValidElement<{ children: ReactNode }>(node) ||
    (node.type !== 'strong' && node.type !== 'em')
  )
    return null
  const values = Children.toArray(node.props.children).map((child) =>
    text(child, depth + 1),
  )
  return values.includes(null) ? null : values.join('')
}
export function readSimpleTable(children: ReactNode): TableRows | null {
  const groups = Children.toArray(children).filter(
    (item) => typeof item !== 'string' || item.trim(),
  )
  if (groups.length !== 2) return null
  const head = childrenOf(groups[0], 'thead')
  const body = childrenOf(groups[1], 'tbody')
  if (head?.length !== 1 || !body || body.length < 2 || body.length > 32)
    return null
  const rows: TableRows = []
  for (const tr of [...head, ...body]) {
    const cells = childrenOf(tr, 'tr')
    if (!cells || cells.length < 2 || cells.length > 10) return null
    const row: string[] = []
    for (const cell of cells) {
      const parts = childrenOf(cell, rows.length ? 'td' : 'th')?.map((item) =>
        text(item),
      )
      if (!parts || parts.includes(null)) return null
      const value = parts.join('').trim()
      if (!value || value.length > 180) return null
      row.push(value)
    }
    rows.push(row)
  }
  return rows
}

const numberPattern =
  /^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|％|ms|s|min|h|秒|毫秒|分钟|小时|元|万元|人|次|个|件|万|亿|MB|GB|kg|km|美元|USD|CNY)?$/u
function readSeries(rows: TableRows, column: number): Series | null {
  let unit: string | undefined
  const values: number[] = []
  for (const row of rows) {
    const found = numberPattern.exec(row[column])
    if (!found || /^0\d/.test(found[1])) return null
    const next = found[2] === '％' ? '%' : (found[2] ?? '')
    if (unit !== undefined && next !== unit) return null
    unit = next
    const n = Number(found[1].replaceAll(',', ''))
    if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER)
      return null
    values.push(n)
  }
  return { column, values, unit: unit ?? '' }
}

export function validDate(label: string) {
  const m =
    /^(\d{4})(?:[-/.](\d{1,2})(?:[-/.](\d{1,2}))?)?$/.exec(label) ??
    /^(\d{4})年(?:(\d{1,2})月(?:(\d{1,2})日)?)?$/.exec(label)
  if (!m) return false
  const [, year, month = '1', day = '1'] = m
  const d = new Date(Date.UTC(+year, +month - 1, +day))
  return (
    d.getUTCFullYear() === +year &&
    d.getUTCMonth() === +month - 1 &&
    d.getUTCDate() === +day
  )
}

// Known units only: a year or a remark in brackets says nothing about scale.
const headerUnit =
  /[（(]\s*((?:[百千万亿]{1,2})?(?:%|％|‰|ms|s|min|h|秒|毫秒|分钟|小时|天|日|周|元|美元|欧元|港元|日元|人|人次|人天|次|个|件|条|份|篇|页|台|套|家|户|单|笔|分|倍|吨|克|公斤|千克|米|公里|平方米|㎡|度|[KMGT]?B|k?g|t|[ckm]?m|k?Wh?|℃|°C|\$[KMB]?|¥|€|£|USD|CNY|RMB|EUR|GBP|HKD|JPY|tokens?|QPS|hours?|days?|minutes?|seconds?|users?|people|items?|times?)?(?:\/[^（）()]{1,12})?)\s*[）)]$/iu
const unitOf = (header: string) =>
  headerUnit.exec(header)?.[1].replace('％', '%')

/**
 * Whether every numeric column can be drawn on one scale. Cells without a
 * unit, or with only a magnitude, do not say so by themselves (people and
 * revenue would share an axis): the headers then have to name one unit, or be
 * the years of one measure.
 */
export function sharesScale({ headers, series }: AnswerData) {
  if (series.length < 2 || series.some(({ unit }) => unit !== series[0].unit))
    return false
  const names = series.map(({ column }) => headers[column])
  const unit = unitOf(names[0])
  return (
    !['', '万', '亿'].includes(series[0].unit) ||
    (Boolean(unit) && names.every((name) => unitOf(name) === unit)) ||
    names.every(validDate)
  )
}

const option =
  /^(?:方案|检索方案|选项|产品|型号|模型|套餐|策略|候选方案|方法|版本|plans?|options?|models?|products?|alternatives?|versions?|approach|방식|모델|옵션|제품)$/i
const dimension =
  /^(?:比较项|对比项|指标|维度|特性|功能|属性|features?|criteria|criterion|metrics?|attributes?|항목|기능)$/i
const event =
  /^(?:事件|里程碑|阶段|进展|任务|节点|活动|说明|内容|events?|milestones?|activities|tasks?|phases?|마일스톤|일정|행사)$/i
const time =
  /^(?:时间|日期|年份|年月|季度|月份|阶段|时间点|date|time|year|month|period|phase|날짜|시간|단계)$/i
const id =
  /^(?:id|编号|编码|序号|代码|代码编号|code|rank|year|年份|邮编|phone|电话|번호)$/i

export function classifyTable(table: TableRows): AnswerData | null {
  let [headers, ...rows] = table
  if (
    !headers ||
    headers.length < 2 ||
    rows.length < 2 ||
    rows.length > 32 ||
    headers.length > 10 ||
    new Set(headers).size !== headers.length ||
    table.some((row) => row.length !== headers.length || row.some((s) => !s))
  )
    return null
  const transposed =
    dimension.test(headers[0]) &&
    headers.length >= 3 &&
    headers.length <= 7 &&
    rows.length <= 8
  if (transposed) {
    const flipped = headers.map((_, i) => table.map((row) => row[i]))
    headers = flipped[0]
    rows = flipped.slice(1)
    if (new Set(headers).size !== headers.length) return null
  }
  const views: DataView[] = []
  const series: Series[] = []
  const labels = rows.map((row) => row[0])
  const unique = new Set(labels).size === rows.length
  if (
    (time.test(headers[0]) || labels.every(validDate)) &&
    event.test(headers[1]) &&
    !labels.some((label) => /^\d{4}[-/.年]/.test(label) && !validDate(label))
  )
    views.push('timeline')
  if (
    unique &&
    (option.test(headers[0]) || transposed) &&
    rows.length <= 6 &&
    headers.length >= 3
  )
    views.push('cards')
  if (
    unique &&
    labels.every((label) => label.length <= 36) &&
    !views.includes('timeline')
  ) {
    for (let i = 1; i < headers.length; i++) {
      if (id.test(headers[i])) continue
      const metric = readSeries(rows, i)
      if (metric) series.push(metric)
    }
    if (series.length && (rows.length >= 3 || views.includes('cards')))
      views.push('chart')
  }
  return views.length ? { headers, rows, views, series } : null
}

// Only convert an entire flat list whose every item starts with a real date.
// Sub-lists, links, citations and other mixed content stay in the source view.
export function datedItems(children: ReactNode): TableRows | null {
  const items = Children.toArray(children).filter(
    (child) => typeof child !== 'string' || child.trim(),
  )
  if (items.length < 2 || items.length > 32) return null
  const rows: TableRows = []
  for (const li of items) {
    const parts = childrenOf(li, 'li')?.map((item) => text(item))
    if (!parts || parts.includes(null)) return null
    const line = parts.join('').trim()
    if (line.length > 240) return null
    const match =
      /^(\d{4}(?:[-/.]\d{1,2}(?:[-/.]\d{1,2})?|年(?:\d{1,2}月(?:\d{1,2}日)?)?)?)\s*(?:[：:—–]|\s-\s)\s*(.+)$/u.exec(
        line,
      )
    if (!match || !validDate(match[1])) return null
    rows.push([match[1], match[2]])
  }
  return rows
}

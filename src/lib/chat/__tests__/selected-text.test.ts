import { afterEach, expect, it } from 'vitest'
import { readSelectedText } from '../selected-text'

/** Selects from one place in the page to another: `[selector, offset]`. */
function select(
  [from, start]: [string, number],
  [to, end]: [string, number] = [from, -1],
) {
  const text = (selector: string, last: boolean) => {
    const element = document.querySelector(selector)!
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let node = texts.nextNode() as Text
    if (last)
      for (let next = texts.nextNode(); next; next = texts.nextNode())
        node = next as Text
    return node
  }
  const last = text(to, end < 0)
  document
    .getSelection()!
    .setBaseAndExtent(
      text(from, false),
      start,
      last,
      end < 0 ? last.length : end,
    )
}
const page = (answer: string) => {
  const { body } = new DOMParser().parseFromString(
    `
    <div id="thread">
      <p id="question">住宿上限是多少？</p>
      <div data-answer-text id="answer">${answer}</div>
      <div id="next"><p>下一条</p></div>
      <div class="markdown-content" id="writing"><p>还在写</p></div>
    </div><p id="outside">别处</p>`,
    'text/html',
  )
  document.body.replaceChildren(...body.childNodes)
  return () =>
    readSelectedText(document.querySelector<HTMLElement>('#thread')!)?.text
}
afterEach(() => {
  document.getSelection()!.removeAllRanges()
  document.body.replaceChildren()
})

it('reads the text of one answer without its citation numbers and controls', () => {
  const read = page(
    `<p id="a">上海每晚 <strong>500</strong> 元<button data-citation-chip>1</button><sup data-citation-number>2</sup>，
     成都 350 元。</p>
     <ul><li>第一<br>换行</li><li id="b">第二</li></ul>`,
  )
  select(['#a', 0], ['#b', -1])
  expect(read()).toBe('上海每晚 500 元， 成都 350 元。\n第一\n换行\n第二')
  select(['#a', 2], ['#a strong', 2])
  expect(read()).toBe('每晚 50')
})

it('keeps the line breaks of code and the columns of a table', () => {
  const read = page(
    `<div data-slot="code-block-header">python <button>Copy</button></div>
     <pre id="code"><code>def f():\n    return 1\n</code></pre>
     <table id="table"><tbody><tr><td>上海</td><td>500</td></tr><tr><td>成都</td><td id="cell">350</td></tr></tbody></table>`,
  )
  select(['#code', 0], ['#cell', -1])
  expect(read()).toBe('def f():\n    return 1\n上海\t500\n成都\t350')
  select(['#code', 0], ['#code', -1])
  expect(read()).toBe('def f():\n    return 1')
})

it('reads a chart as its rows, and leaves out what only belongs to the page', () => {
  const read = page(
    `<p id="a">历年标准</p>
     <div class="answer-chart"><div class="data-controls">城市 · 香港 1,100</div>
       <button data-row="上海 · 2025 500 · 2026 550"><span>上海</span>500 550</button>
       <button data-row="香港 · 2025 1,000 · 2026 1,100"><span>香港</span>1,000 1,100</button>
       <div class="answer-ends">上海 香港</div></div>
     <div class="data-controls">方案 · 2</div>
     <div><span aria-hidden="true">01</span>方案甲</div>
     <p id="b">公式 <span class="katex"><span class="katex-html" aria-hidden="true">n×2</span></span></p>`,
  )
  select(['#a', 0], ['#b', -1])
  expect(read()).toBe(
    '历年标准\n上海 · 2025 500 · 2026 550\n香港 · 2025 1,000 · 2026 1,100\n方案甲\n公式 n×2',
  )
})

it('takes a triple click, which ends in the next message, for its paragraph', () => {
  const read = page('<p id="a">整段文字</p>')
  select(['#a', 0], ['#next p', 0])
  expect(read()).toBe('整段文字')
  select(['#a', 0], ['#next p', 2])
  expect(read()).toBeUndefined()
})

it('has nothing to read outside one finished answer', () => {
  const read = page('<p id="a">整段文字</p>')
  expect(read()).toBeUndefined()
  for (const place of ['#question', '#writing', '#outside']) {
    select([place, 0])
    expect(read()).toBeUndefined()
  }
  select(['#question', 0], ['#a', -1])
  expect(read()).toBeUndefined()
  select(['#a', 1], ['#a', 1])
  expect(read()).toBeUndefined()
})

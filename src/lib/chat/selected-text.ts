/** Set by `AnswerReading` on the text of a finished answer. */
const ANSWER = '[data-answer-text]'

/** Controls and numbers that stand in the text but are not part of it. */
const APART =
  '[data-citation-chip],[data-citation-number],[data-slot="code-block-header"],[role="radiogroup"],.data-controls,button,svg,figure,.sr-only,[aria-hidden="true"]:not(.katex *)'
const BLOCKS =
  'p,div,li,h1,h2,h3,h4,h5,h6,pre,blockquote,table,tr,ul,ol,dl,dt,dd'

const elementOf = (node: Node) =>
  node instanceof Element ? node : node.parentElement

/** Where one line ends and the next begins; no answer contains it. */
const BREAK = '\uE000'

function readText(range: Range): string {
  const inCode = elementOf(range.commonAncestorContainer)?.closest('pre')
  const copy = document.createElement('div')
  copy.append(range.cloneContents())
  // A chart is read as the rows it draws, not as its axis and its controls.
  for (const chart of copy.querySelectorAll('.answer-chart'))
    chart.replaceChildren(
      ...Array.from(chart.querySelectorAll('[data-row]'), (row) => {
        const line = document.createElement('div')
        line.textContent = row.getAttribute('data-row')
        return line
      }),
    )
  for (const element of copy.querySelectorAll(APART)) element.remove()
  const texts = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
  while (texts.nextNode()) {
    const text = texts.currentNode as Text
    if (!inCode && !text.parentElement?.closest('pre'))
      text.data = text.data.replace(/\s+/g, ' ')
  }
  for (const line of copy.querySelectorAll('br')) line.replaceWith(BREAK)
  for (const cell of copy.querySelectorAll('td,th')) cell.after('\t')
  for (const block of copy.querySelectorAll(BLOCKS)) {
    block.before(BREAK)
    block.after(BREAK)
  }
  return (copy.textContent ?? '')
    .replace(/\u200b/g, '')
    .replace(/[\s\uE000]*\uE000 ?/g, '\n')
    .trim()
}

export interface SelectedText {
  text: string
  range: Range
}

/**
 * The text selected inside one finished answer below `root`, without citation
 * numbers and controls. Null for anything else: nothing selected, a selection
 * across messages, a question, an answer still being written.
 */
export function readSelectedText(root: HTMLElement): SelectedText | null {
  const selection = document.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return null
  const selected = selection.getRangeAt(0)
  const start = elementOf(selected.startContainer)
  const end = elementOf(selected.endContainer)
  const answer = start?.closest(ANSWER) ?? end?.closest(ANSWER)
  if (!answer || !root.contains(answer)) return null
  if (elementOf(selected.commonAncestorContainer)?.closest('button'))
    return null
  // A triple click ends at the start of whatever follows the paragraph. That
  // still counts, as long as no text outside the answer belongs to it.
  const range = document.createRange()
  range.selectNodeContents(answer)
  if (answer.contains(selected.startContainer))
    range.setStart(selected.startContainer, selected.startOffset)
  if (answer.contains(selected.endContainer))
    range.setEnd(selected.endContainer, selected.endOffset)
  if (range.toString().trim() !== selected.toString().trim()) return null
  const text = readText(range)
  return text ? { text, range } : null
}

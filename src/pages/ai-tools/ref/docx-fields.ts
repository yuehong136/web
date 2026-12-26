import { isFilled } from './merge-ai-fields'

const FIELD = /\{\{\s*([^{}]+?)\s*\}\}/g

/** The marks of one placeholder; a document may repeat it. */
export type DocxFields = Map<string, HTMLElement[]>

const STYLE = `
mark[data-field] { background: none; color: inherit; }
mark[data-filled] { background: var(--preview-mark); border-radius: 2px; }
mark[data-active] { background: var(--preview-mark-current); border-radius: 2px; }
`

function textNodes(root: Element): Text[] {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* SHOW_TEXT */)
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (!node.parentElement?.closest('mark[data-field]')) nodes.push(node)
  }
  return nodes
}

/**
 * Turns each {{field}} of a rendered document into a mark whose text can
 * follow the form. Word splits a placeholder over several runs at will, so a
 * paragraph is read as a whole; the mark takes the format of the first run.
 */
export function markDocxFields(
  doc: Document,
  keys: readonly string[],
): DocxFields {
  const known = new Map(keys.map((key) => [key.trim(), key]))
  const fields: DocxFields = new Map()
  const style = doc.createElement('style')
  style.textContent = STYLE
  doc.head.append(style)

  for (const paragraph of doc.querySelectorAll('.docx-wrapper p')) {
    const nodes = textNodes(paragraph)
    const starts: number[] = []
    let text = ''
    for (const node of nodes) {
      starts.push(text.length)
      text += node.data
    }
    // From the end, so that the places before a mark keep their offsets.
    for (const match of [...text.matchAll(FIELD)].reverse()) {
      const key = known.get(match[1])
      if (key === undefined) continue
      const end = match.index + match[0].length
      const first = starts.findLastIndex((start) => start <= match.index)
      const place = nodes[first].splitText(match.index - starts[first])
      if (place.length > match[0].length) place.splitText(match[0].length)
      for (let index = first + 1; starts[index] < end; index += 1)
        nodes[index].deleteData(0, end - starts[index])
      const mark = doc.createElement('mark')
      mark.dataset.field = key
      mark.textContent = match[0]
      place.replaceWith(mark)
      fields.set(key, [mark, ...(fields.get(key) ?? [])])
    }
  }
  return fields
}

/** Shows the form's values in the document; an empty field keeps its name. */
export function showDocxValues(
  fields: DocxFields,
  values: Readonly<Record<string, string>>,
  active: string | null,
) {
  for (const [key, marks] of fields) {
    const value = values[key]
    const filled = isFilled(value)
    for (const mark of marks) {
      const text = filled ? value : `{{${key}}}`
      if (mark.textContent !== text) mark.textContent = text
      mark.toggleAttribute('data-filled', filled)
      mark.toggleAttribute('data-active', key === active)
    }
  }
}

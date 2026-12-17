export interface Heading {
  /** Position among the rendered headings, for jumping back to it. */
  index: number
  level: number
  title: string
}

// Index the actual rendered headings. Code examples, quoted titles and nested
// content cannot create destinations. Scope every jump to this message.
export const titles = ':scope > .x-markdown > :is(h1,h2,h3,h4,h5,h6)'
export function readOutline(body: HTMLElement): Heading[] {
  const headings = body.querySelectorAll<HTMLElement>(titles)
  return Array.from(headings, (element, index) => ({
    index,
    level: Number(element.tagName[1]),
    title: element.textContent.trim(),
  })).filter((item) => item.title)
}

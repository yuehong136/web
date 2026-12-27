import type {
  Article,
  ArtifactItem,
  CompilationHit,
} from '@/api/knowledge-compilation'
import { wikiLink } from '../wiki-link'

/** A page's name in the address, e.g. `concept/hybrid-search`. */
export const pageKey = ({
  page_type,
  slug,
}: Pick<ArtifactItem, 'page_type' | 'slug'>) =>
  slug.startsWith(page_type + '/') ? slug : `${page_type}/${slug}`

/** A page the list does not know, from a link that was kept or shared. */
export function readPageKey(key: string): ArtifactItem | null {
  const end = key.indexOf('/')
  return end > 0 && end < key.length - 1
    ? { page_type: key.slice(0, end), slug: key, title: '' }
    : null
}

export interface Topic {
  name: string
  pages: ArtifactItem[]
}

const sameText = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

/** The table of contents: a topic opens with the page of the same name. */
export function groupTopics(items: ArtifactItem[], locale?: string): Topic[] {
  const topics = new Map<string, ArtifactItem[]>()
  for (const item of items) {
    const name = item.topic?.trim() || item.title
    const pages = topics.get(name)
    if (pages) pages.push(item)
    else topics.set(name, [item])
  }
  return Array.from(topics, ([name, pages]) => ({
    name,
    pages: pages.toSorted(
      (a, b) =>
        Number(sameText(b.title, name)) - Number(sameText(a.title, name)),
    ),
  })).sort((a, b) => a.name.localeCompare(b.name, locale, { numeric: true }))
}

/** A topic that is only the page of the same name needs no heading. */
export const isSinglePage = ({ name, pages }: Topic) =>
  pages.length === 1 && sameText(pages[0].title, name)

export function filterTopics(topics: Topic[], text: string): Topic[] {
  const query = text.trim().toLowerCase()
  if (!query) return topics
  return topics.flatMap((topic) => {
    if (topic.name.toLowerCase().includes(query)) return [topic]
    const pages = topic.pages.filter(({ title, summary }) =>
      `${title}\n${summary ?? ''}`.toLowerCase().includes(query),
    )
    return pages.length ? [{ ...topic, pages }] : []
  })
}

/** The article without the title it repeats: the page shows that itself. */
export function articleBody(title: string, content: string) {
  const [line, heading] =
    content.match(/^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/) ?? []
  return line && sameText(heading, title) ? content.slice(line.length) : content
}

/**
 * A skill without the record it is generated with, which repeats the name and
 * the first lines and would be shown as a heading.
 */
export const skillBody = (content: string) =>
  content.replace(
    /^---\r?\nname: [^\r\n]*\r?\ndescription: >\r?\n {2}[^\r\n]*\r?\nlevel: \d+\r?\nnum_documents: \d+\r?\n---\r?\n\r?\n(?=## Overview)/,
    '',
  )

/** The words of a text without its headings and marks, for a line or two of it. */
export const plain = (markdown: string) =>
  markdown
    .replace(/^\s*#.*$/gm, '')
    // Also a link that was cut off in the middle.
    .replace(/!?\[([^\]]*)(\]\([^)]*\)?|$)/g, '$1')
    .replace(/[*`]|__/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const letters = (markdown: string) =>
  plain(markdown).replace(/[^\p{L}\p{N}]/gu, '')

/**
 * What a page is about, unless its text begins by saying so. The server takes
 * the summary from the first paragraph, and from the title if there is none.
 */
export function pageSummary({
  title,
  summary = '',
  content_md_rendered: content,
}: Article) {
  const text = plain(summary)
  const repeated =
    sameText(text, title) ||
    letters(content.slice(0, 4000)).startsWith(letters(summary))
  return repeated ? '' : text
}

/**
 * A search result in words. A part of a document's structure comes as the
 * record it is stored as: something with a name, or a link between two.
 */
export function readHit({
  title: called,
  content,
  compile_kwd,
}: Pick<CompilationHit, 'title' | 'content' | 'compile_kwd'>) {
  // Without a name the server answers with the kind it is stored as.
  const title = called === compile_kwd ? '' : called
  let record: Record<string, unknown>
  try {
    record = JSON.parse(content) as typeof record
  } catch {
    return { title, content }
  }
  if (!record || typeof record !== 'object' || Array.isArray(record))
    return { title, content }
  const word = (...names: string[]) =>
    names
      .map((name) => record[name])
      .find((value): value is string => typeof value === 'string' && !!value)
  const from = word('source', 'src', 'from')
  const to = word('target', 'tgt', 'to')
  const name =
    word('name', 'text', 'term', 'title') ??
    (from && to ? `${from} → ${to}` : undefined)
  return {
    title: name ?? title,
    content:
      word('description', 'definition_excerpt') ??
      Object.entries(record)
        .filter(([key]) => !/(^|_)ids?$/.test(key))
        .flatMap(([, value]) => value)
        .filter(
          (value) =>
            typeof value === 'string' &&
            !!value &&
            ![name, from, to].includes(value),
        )
        .join(' · '),
  }
}

/**
 * The page an article links to. Compiled pages link as `artifact/{base}/{slug}`,
 * some models write the path of the page alone.
 */
export function linkedPage(href: string, dataset: string): string | null {
  const path = href.split(/[?#]/)[0].replace(/^\/+/, '')
  const prefix = `artifact/${dataset}/`
  if (!path.startsWith(prefix)) {
    const page = wikiLink(href, dataset)
    return page && pageKey(page)
  }
  try {
    return decodeURIComponent(path.slice(prefix.length)) || null
  } catch {
    return null
  }
}

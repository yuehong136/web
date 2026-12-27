export enum DocumentParserType {
  Naive = 'naive',
  Qa = 'qa',
  Resume = 'resume',
  Manual = 'manual',
  Table = 'table',
  Paper = 'paper',
  Book = 'book',
  Laws = 'laws',
  Presentation = 'presentation',
  Picture = 'picture',
  One = 'one',
  Audio = 'audio',
  Email = 'email',
  Tag = 'tag',
  KnowledgeGraph = 'knowledge_graph',
}

export const DOCUMENT_PARSER_TYPE_LABELS: Record<DocumentParserType, string> = {
  [DocumentParserType.Naive]: 'General',
  [DocumentParserType.Qa]: 'Q&A',
  [DocumentParserType.Resume]: 'Resume',
  [DocumentParserType.Manual]: 'Manual',
  [DocumentParserType.Table]: 'Table',
  [DocumentParserType.Paper]: 'Paper',
  [DocumentParserType.Book]: 'Book',
  [DocumentParserType.Laws]: 'Laws',
  [DocumentParserType.Presentation]: 'Presentation',
  [DocumentParserType.Picture]: 'Picture',
  [DocumentParserType.One]: 'One',
  [DocumentParserType.Audio]: 'Audio',
  [DocumentParserType.Email]: 'Email',
  [DocumentParserType.Tag]: 'Tag',
  [DocumentParserType.KnowledgeGraph]: 'Knowledge Graph',
}

/** Both ids exist on saved datasets. The configuration form uses naive. */
export const parserFormId = (id: string) =>
  id === 'general' ? DocumentParserType.Naive : id

export function isBuiltinParser(id: string): id is DocumentParserType {
  return (
    id !== DocumentParserType.KnowledgeGraph &&
    id !== DocumentParserType.Tag &&
    Object.hasOwn(DOCUMENT_PARSER_TYPE_LABELS, id)
  )
}

type BuiltinParser = {
  parser_id: string
  title: string
  enabled: boolean
}

/**
 * A workspace controls order and display names. It cannot grant parsers
 * disabled by the engine, excluded by the source or absent from the catalog.
 */
export function selectBuiltinParsers(
  catalog: readonly BuiltinParser[],
  preferences: string,
  source?: readonly string[],
  runtime: 'python' | 'go' = 'python',
) {
  const available = new Map(catalog.map((row) => [row.parser_id, row]))
  const names = new Map<DocumentParserType, string>()
  const entries = preferences.split(',').filter((item) => item.trim())
  const order = entries.length
    ? entries
    : Object.keys(DOCUMENT_PARSER_TYPE_LABELS)
  for (const entry of order) {
    const [id, ...title] = entry.split(':')
    const value = parserFormId(id.trim())
    if (!isBuiltinParser(value) || names.has(value)) continue
    const label = title.join(':').trim()
    names.set(value, label === DOCUMENT_PARSER_TYPE_LABELS[value] ? '' : label)
  }
  // Both runtimes enforce the same workspace and reader restrictions. Go
  // publishes its preferred ordering, Python keeps the workspace order.
  const ids = runtime === 'go' ? available.keys() : names.keys()
  return Array.from(ids).flatMap((value) => {
    if (!isBuiltinParser(value)) return []
    const name = names.get(value)
    const row = available.get(value)
    return row && name !== undefined && (!source || source.includes(value))
      ? [{ value, name, title: row.title, disabled: !row.enabled }]
      : []
  })
}

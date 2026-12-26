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
    Object.hasOwn(DOCUMENT_PARSER_TYPE_LABELS, id)
  )
}

import {
  BookOpen,
  FileText,
  GitCompareArrows,
  Lightbulb,
  ListChecks,
  NotebookPen,
  Quote,
  ScanSearch,
} from 'lucide-react'

const summarize = { key: 'summarize', icon: FileText }
const compare = { key: 'compare', icon: GitCompareArrows }
const plan = { key: 'draft', icon: NotebookPen }
const explain = { key: 'explain', icon: Lightbulb }
const gaps = { key: 'gaps', icon: ScanSearch }
const cite = { key: 'cite', icon: Quote }

/** The actions describe the context a user actually selected, never inferred access. */
export const starterSets = {
  default: [summarize, compare, plan, explain],
  app: [{ key: 'lookup', icon: BookOpen }, compare, gaps],
  file: [{ key: 'read', icon: FileText }, gaps, plan],
  files: [{ key: 'crossCheck', icon: GitCompareArrows }, summarize, gaps],
  draft: [cite, gaps, { key: 'checklist', icon: ListChecks }],
} as const

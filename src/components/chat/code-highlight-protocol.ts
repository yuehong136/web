import type { CodeHighlighter } from '@/components/chat/code-highlighter'

/** What the page asks the highlighting worker for: one block, as it is now. */
export interface HighlightRequest {
  id: number
  code: string
  /** As the model wrote it; the worker falls back to text for an unknown one. */
  language: string
}

/** The highlighted block as a tree. It is data: nothing in it is parsed as HTML. */
export interface HighlightedCode {
  /** The language that was used, `text` when the requested one is unknown. */
  language: string
  tree: ReturnType<CodeHighlighter['codeToHast']>
}

export type HighlightResponse =
  | ({ id: number } & HighlightedCode)
  // The worker is fine, this block could not be highlighted: shown plain.
  | { id: number; error: string }

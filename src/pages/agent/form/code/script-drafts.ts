/** The code of a language that is not on the canvas right now. */
export interface ScriptDraft {
  script: string
  /** What this code returns, as declared when it left. */
  type: string
}

/**
 * A node saves one script. While its canvas is open, the code written in the
 * other language waits here, so that trying a language never costs any work.
 * Memory only: it is neither saved with the canvas nor kept in the browser.
 */
const drafts = new Map<string, ScriptDraft>()

const keyOf = (nodeId: string, lang: string) => `${nodeId} ${lang}`

export const readScriptDraft = (nodeId = '', lang: string) =>
  drafts.get(keyOf(nodeId, lang))

/** Without a draft the language starts from its template again. */
export function keepScriptDraft(
  nodeId = '',
  lang: string,
  draft: ScriptDraft | undefined,
) {
  if (draft) drafts.set(keyOf(nodeId, lang), draft)
  else drafts.delete(keyOf(nodeId, lang))
}

/** Another canvas can hold nodes with the same ids. */
export const clearScriptDrafts = () => drafts.clear()

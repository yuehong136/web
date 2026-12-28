import { useQueryClient } from '@tanstack/react-query'
import { rememberScopedDocument } from '@/hooks/use-scoped-documents'
import type { DocumentScope } from '@/lib/chat/document-scope'
import type { ReferenceChunk } from '@/utils/reference-replacer'

/** From a cited source: limits the next questions to it and goes to the draft. */
export function useAskDocument(
  scope: DocumentScope | null,
  focusComposer: () => void,
) {
  const client = useQueryClient()
  if (!scope) return undefined
  return ({ document_id: id, document_name: name }: ReferenceChunk) => {
    if (!id) return
    if (name) rememberScopedDocument(client, { id, name })
    scope.setDocIds([id])
    // A side sheet gives the focus back first, as it closes.
    requestAnimationFrame(focusComposer)
  }
}

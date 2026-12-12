import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getOriginalSourceLink } from '@/components/chat/reference-meta'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import type { RetrievalResultView } from './types'

/** Both the list and its inspector open the same authenticated document viewer. */
export function ResultSourceLink({
  kbId,
  doc,
}: {
  kbId?: string
  doc: RetrievalResultView['doc']
}) {
  const { t } = useTranslation()
  if (
    !kbId ||
    kbId !== doc.datasetId ||
    typeof doc.id !== 'string' ||
    !doc.id.trim() ||
    doc.id === '.' ||
    doc.id === '..'
  )
    return null

  const original = getOriginalSourceLink({
    kind: 'document',
    documentId: doc.id,
    documentName: doc.name,
  })
  return (
    <Tooltip content={t(original.hintKey)}>
      <Button asChild variant="ghost" size="icon-sm">
        <a
          href={original.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t(original.hintKey)}
        >
          <ExternalLink className="size-icon-sm" aria-hidden />
        </a>
      </Button>
    </Tooltip>
  )
}

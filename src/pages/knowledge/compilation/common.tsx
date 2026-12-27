import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { CollapsibleSection } from '@/components/ui/collapsible-section'
import type { CompilationGraph } from '@/api/knowledge-compilation'

/** What an entity is called, also where it came without a name. Its ID is a
 * hash that tells the reader nothing. */
export const entityName = (
  { name, slug }: CompilationGraph['entities'][number],
  unnamed: string,
) => (name?.trim() ? name : slug || unnamed)

export function Feedback({
  error,
  retry,
}: {
  error: unknown
  retry?: () => void
}) {
  const { t } = useTranslation()
  if (!error) return null
  const text =
    error instanceof APIError &&
    ([401, 403].includes(error.status) ||
      ['401', '403', '109'].includes(error.code))
      ? t('knowledge.compilation.forbidden')
      : error instanceof APIError && error.code === 'DOCUMENT_CHANGED'
        ? t('knowledge.compilation.changed')
        : retry
          ? t('knowledge.compilation.error')
          : t('knowledge.compilation.unknown')
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-space-sm text-sm text-danger-fg"
    >
      {text}
      {retry && (
        <Button type="button" variant="outline" size="sm" onClick={retry}>
          {t('knowledge.common.retry')}
        </Button>
      )}
    </div>
  )
}
export function Pager({
  page,
  total,
  change,
}: {
  page: number
  total: number
  change: (page: number) => void
}) {
  const { t } = useTranslation()
  if (page === 1 && total <= 20) return null
  return (
    <div className="flex items-center gap-space-sm">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        {t('knowledge.compilation.previous')}
      </Button>
      <span>{page}</span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page * 20 >= total}
        onClick={() => change(page + 1)}
      >
        {t('knowledge.compilation.next')}
      </Button>
    </div>
  )
}
export function Links({ graph }: { graph: CompilationGraph }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-space-sm text-sm break-words">
      <CollapsibleSection
        title={`${t('knowledge.compilation.entities')} (${graph.entities.length})`}
        contentClassName="pt-space-xs"
      >
        <ul className="max-h-64 overflow-auto">
          {graph.entities.map((entity, index) => (
            <li key={index} className="py-space-xs">
              <strong>
                {entityName(entity, t('knowledge.graph.unnamed'))}
              </strong>{' '}
              {entity.type} {entity.description ?? entity.discription}
            </li>
          ))}
        </ul>
      </CollapsibleSection>
      <CollapsibleSection
        title={`${t('knowledge.compilation.relations')} (${graph.relations.length})`}
        contentClassName="pt-space-xs"
      >
        <ul className="max-h-64 overflow-auto">
          {graph.relations.map((link, index) => (
            <li key={index} className="py-space-xs">
              {link.from} → {link.to} {link.type} {link.description}
            </li>
          ))}
        </ul>
      </CollapsibleSection>
    </div>
  )
}

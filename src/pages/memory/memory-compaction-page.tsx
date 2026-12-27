import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ConsolePageTemplate } from '@/components/page-templates/console-page-template'
import { PageHeader } from '@/components/patterns/page-header'
import { MemoryPageNotes } from '@/components/memory/memory-page-notes'
import { MemoryUnavailable } from '@/components/memory/memory-unavailable'
import { useMemoryCapabilities } from '@/hooks/use-memory-revisions'
import { MemoryCompactionWorkspace } from '@/components/memory/memory-compaction-workspace'
import { useMemoryPageHead } from './detail/memory-identity'

export function MemoryCompactionPage() {
  const { id } = useParams<{ id: string }>(),
    { t } = useTranslation(),
    head = useMemoryPageHead(id),
    [params] = useSearchParams()
  const { data: capabilities } = useMemoryCapabilities(id ?? '')
  // A link to one operation still opens its record.
  const unavailable =
    !!capabilities &&
    !capabilities.context_compactions?.supported &&
    !params.get('compaction_operation')
  return (
    <ConsolePageTemplate>
      <PageHeader
        {...head}
        title={t('memory.compaction.title')}
        description={t('memory.compaction.description')}
        actions={[
          {
            key: 'notes',
            label: t('memory.page.notes'),
            // Beside the title on phones, too: it opens a note, not a page.
            primary: true,
            control: (
              <MemoryPageNotes
                notes={[
                  'memory.compaction.notes.cost',
                  'memory.compaction.notes.separate',
                  'memory.compaction.notes.check',
                ]}
              />
            ),
          },
        ]}
      />
      <div className="min-w-0 space-y-space-lg p-space-lg">
        {id &&
          (unavailable ? (
            <MemoryUnavailable memoryId={id}>
              {t('memory.compaction.unavailable')}
            </MemoryUnavailable>
          ) : (
            <MemoryCompactionWorkspace key={id} memoryId={id} />
          ))}
      </div>
    </ConsolePageTemplate>
  )
}

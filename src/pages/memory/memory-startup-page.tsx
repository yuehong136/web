import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ConsolePageTemplate } from '@/components/page-templates/console-page-template'
import { PageHeader } from '@/components/patterns/page-header'
import {
  PageLoadingState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { useMemoryCapabilities } from '@/hooks/use-memory-revisions'
import { useMemoryPageHead } from './detail/memory-identity'
import { MemoryPageNotes } from '@/components/memory/memory-page-notes'
import { MemoryUnavailable } from '@/components/memory/memory-unavailable'
import { MemoryStartupWorkspace } from '@/components/memory/memory-startup-workspace'
export function MemoryStartupPage() {
  const { id } = useParams<{ id: string }>()
  return id ? <StartupPage key={id} memoryId={id} /> : null
}
function StartupPage({ memoryId }: { memoryId: string }) {
  const { t } = useTranslation(),
    head = useMemoryPageHead(memoryId),
    cap = useMemoryCapabilities(memoryId),
    startup = cap.data?.startup_context
  return (
    <ConsolePageTemplate>
      <PageHeader
        {...head}
        title={t('memory.startup.title')}
        description={t('memory.startup.description')}
        actions={[
          {
            key: 'notes',
            label: t('memory.page.notes'),
            // Beside the title on phones, too: it opens a note, not a page.
            primary: true,
            control: (
              <MemoryPageNotes
                notes={[
                  'memory.startup.notes.click',
                  'memory.startup.notes.confirmed',
                  'memory.startup.notes.copy',
                ]}
              />
            ),
          },
        ]}
      />
      <div className="min-w-0 space-y-space-lg p-space-lg">
        {cap.isPending ? (
          <PageLoadingState />
        ) : cap.isError ? (
          <PageErrorState onRetry={() => cap.refetch()} />
        ) : startup?.supported ? (
          <MemoryStartupWorkspace memoryId={memoryId} capability={startup} />
        ) : (
          <MemoryUnavailable memoryId={memoryId}>
            {t('memory.startup.unsupported')}
          </MemoryUnavailable>
        )}
      </div>
    </ConsolePageTemplate>
  )
}

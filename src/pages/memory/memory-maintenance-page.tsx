import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Layers } from 'lucide-react'
import { ConsolePageTemplate } from '@/components/page-templates/console-page-template'
import { PageHeader } from '@/components/patterns/page-header'
import {
  PageLoadingState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { useMemoryCapabilities } from '@/hooks/use-memory-revisions'
import { MemoryPageNotes } from '@/components/memory/memory-page-notes'
import { MemoryUnavailable } from '@/components/memory/memory-unavailable'
import { MemoryDreamingWorkspace } from '@/components/memory/memory-dreaming-workspace'
import { useMemoryPageHead } from './detail/memory-identity'

export function MemoryMaintenancePage() {
  const { id } = useParams<{ id: string }>()
  return id ? <MemoryMaintenance key={id} memoryId={id} /> : null
}

function MemoryMaintenance({ memoryId }: { memoryId: string }) {
  const { t } = useTranslation()
  const head = useMemoryPageHead(memoryId)
  const capabilities = useMemoryCapabilities(memoryId)
  return (
    <ConsolePageTemplate>
      <PageHeader
        {...head}
        title={t('memory.dreaming.title')}
        description={t('memory.dreaming.description')}
        actions={[
          {
            key: 'notes',
            label: t('memory.page.notes'),
            // Beside the title on phones, too: it opens a note, not a page.
            primary: true,
            control: (
              <MemoryPageNotes
                notes={[
                  'memory.dreaming.notes.separate',
                  'memory.dreaming.notes.review',
                  'memory.dreaming.notes.click',
                ]}
              />
            ),
          },
          capabilities.data?.maintenance?.discoveries?.supported && {
            key: 'batches',
            label: t('memory.incremental.title'),
            phoneIcon: <Layers aria-hidden="true" />,
            to: `/memory/${encodeURIComponent(memoryId)}/maintenance/batches`,
            variant: 'outline',
          },
        ]}
      />
      <div className="space-y-space-lg p-space-lg">
        {capabilities.isPending ? (
          <PageLoadingState />
        ) : capabilities.isError ? (
          <PageErrorState onRetry={() => capabilities.refetch()} />
        ) : capabilities.data?.maintenance?.supported ? (
          <MemoryDreamingWorkspace
            memoryId={memoryId}
            capabilities={capabilities.data}
          />
        ) : (
          <MemoryUnavailable memoryId={memoryId}>
            {t('memory.dreaming.unsupported')}
          </MemoryUnavailable>
        )}
      </div>
    </ConsolePageTemplate>
  )
}

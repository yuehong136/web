import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ListChecks } from 'lucide-react'
import { ConsolePageTemplate } from '@/components/page-templates/console-page-template'
import { PageHeader } from '@/components/patterns/page-header'
import {
  PageLoadingState,
  PageErrorState,
} from '@/components/patterns/page-states'
import { Alert } from '@/components/ui/alert'
import { useMemoryCapabilities } from '@/hooks/use-memory-revisions'
import { MemoryPageNotes } from '@/components/memory/memory-page-notes'
import { MemoryUnavailable } from '@/components/memory/memory-unavailable'
import { MemoryIncrementalWorkspace } from '@/components/memory/memory-incremental-workspace'
import { useMemoryPageHead } from './detail/memory-identity'

export function MemoryIncrementalPage() {
  const { id } = useParams<{ id: string }>()
  return id ? <MemoryIncremental key={id} memoryId={id} /> : null
}

function MemoryIncremental({ memoryId }: { memoryId: string }) {
  const { t } = useTranslation()
  const head = useMemoryPageHead(memoryId)
  const capability = useMemoryCapabilities(memoryId)
  const incremental = capability.data?.maintenance?.discoveries
  return (
    <ConsolePageTemplate>
      <PageHeader
        {...head}
        title={t('memory.incremental.title')}
        description={t('memory.incremental.description')}
        actions={[
          {
            key: 'notes',
            label: t('memory.page.notes'),
            // Beside the title on phones, too: it opens a note, not a page.
            primary: true,
            control: (
              <MemoryPageNotes
                notes={[
                  'memory.incremental.notes.analyzed',
                  'memory.incremental.notes.plan',
                  'memory.incremental.notes.review',
                ]}
              />
            ),
          },
          {
            key: 'manual',
            label: t('memory.incremental.manualJobs'),
            phoneIcon: <ListChecks aria-hidden="true" />,
            to: `/memory/${encodeURIComponent(memoryId)}/maintenance`,
            variant: 'outline',
          },
        ]}
      />
      <div className="space-y-space-lg p-space-lg">
        {capability.isPending ? (
          <PageLoadingState />
        ) : capability.isError ? (
          <PageErrorState onRetry={() => capability.refetch()} />
        ) : !incremental?.supported ? (
          <MemoryUnavailable memoryId={memoryId}>
            {t('memory.incremental.unsupported')}
          </MemoryUnavailable>
        ) : !capability.data?.revisions?.managed ? (
          <Alert variant="warning">
            {t('memory.incremental.managedRequired')}
          </Alert>
        ) : (
          <MemoryIncrementalWorkspace
            memoryId={memoryId}
            capabilities={incremental}
            targetCapability={
              capability.data?.maintenance?.target_recommendations
            }
          />
        )}
      </div>
    </ConsolePageTemplate>
  )
}

import { ModelOwner } from '@/hooks/model-owner'
import { useMemo, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useParams } from 'react-router-dom'
import { useFetchKnowledgeDetail } from '@/hooks/use-knowledge-request'
import { isOutage } from '@/lib/is-outage'
import { PageErrorState } from '@/components/patterns'
import { useRegisterSecondaryNavigation } from '@/components/layout/workbench-navigation'
import { usePageEntityTitle } from '@/components/layout/route-document'
import type { KnowledgeDetailOutletContext } from './components/knowledge-section-template'
import { KnowledgeNavigationPanel } from './components/knowledge-navigation-panel'
import { UploadDockHost } from './uploads/upload-dock-host'

/**
 * Loads the knowledge base and hands the shell's secondary panel its
 * identity and sections (with the single way back to the list). Each section
 * page renders its own `DetailTemplate` head, so there is no stacked layout
 * header.
 */
const KnowledgeDetailLayout: FC = () => {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const {
    knowledgeBase: currentKnowledgeBase,
    isError,
    error,
    refetch,
  } = useFetchKnowledgeDetail(id)
  usePageEntityTitle(currentKnowledgeBase?.name)

  const navigationManaged = useRegisterSecondaryNavigation(
    useMemo(
      () =>
        id
          ? {
              section: 'knowledge' as const,
              title: currentKnowledgeBase?.name || t('layout.nav.knowledge'),
              groups: [],
              contentOnly: true,
              content: (
                <KnowledgeNavigationPanel
                  knowledgeBaseId={id}
                  knowledgeBase={currentKnowledgeBase ?? null}
                />
              ),
            }
          : null,
      [id, currentKnowledgeBase, t],
    ),
  )

  const outletContext = useMemo<KnowledgeDetailOutletContext>(
    () => ({ navigationManaged }),
    [navigationManaged],
  )

  // Settings with unsaved work must not close because a refresh failed.
  if (isError && !(currentKnowledgeBase && isOutage(error))) {
    return (
      <PageErrorState
        title={t('knowledge.detail.errorTitle')}
        description={t('knowledge.detail.errorDescription')}
        retryLabel={t('knowledge.common.retry')}
        onRetry={() => void refetch()}
      />
    )
  }

  // The page renders beside the detail request, not after it: the route
  // loader has already started that request, and each page under here reads
  // the knowledge base from the same cache entry and shows its own pending
  // state for the parts that need it.
  return (
    <ModelOwner.Provider
      value={currentKnowledgeBase ? currentKnowledgeBase.tenant_id : null}
    >
      <Outlet context={outletContext} />
      {id ? <UploadDockHost datasetId={id} /> : null}
    </ModelOwner.Provider>
  )
}

export { KnowledgeDetailLayout }

// Keep these sections’ dependency lists with their parent layout, off the shared entry.
export const loadDocuments = () => import('./documents/KnowledgeDocumentsPage')
export const loadCompilation = () => import('./compilation')

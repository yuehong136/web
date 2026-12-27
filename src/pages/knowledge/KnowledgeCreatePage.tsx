import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { DetailTemplate } from '@/components/page-templates'
import { ROUTES } from '@/constants'
import { CreateKnowledgeForm } from './create/create-knowledge-form'
import { knowledgePaths } from './list/use-knowledge-list-page'

/**
 * The one way to create a knowledge base: a name and, if there are any, its
 * first files. Its documents page opens next, with the uploads under way.
 */
export function KnowledgeCreatePage() {
  const navigate = useNavigate()
  const { t } = useTranslation()

  return (
    <DetailTemplate
      title={t('knowledge.create.title')}
      crumbs={[{ label: t('knowledge.nav.knowledge'), to: ROUTES.KNOWLEDGE }]}
      subline={
        <p className="text-xs text-fg-subtle">
          {t('knowledge.create.description')}
        </p>
      }
    >
      <div className="mx-auto w-full max-w-[calc(45rem*var(--text-scale,1))] px-space-md py-space-lg sm:px-space-xl">
        <CreateKnowledgeForm
          onCancel={() => navigate(ROUTES.KNOWLEDGE)}
          onCreated={(id) => navigate(knowledgePaths.documents(id))}
        />
      </div>
    </DetailTemplate>
  )
}

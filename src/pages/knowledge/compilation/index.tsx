import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { KnowledgeSectionTemplate } from '@/pages/knowledge/components/knowledge-section-template'
import { DocumentOutline } from './document-outline'
import { Results } from './results'
import { LinkedMethod } from './method-author'
import { CompilationSearch } from './search'
import { Templates } from './templates'

export function KnowledgeCompilationPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  return (
    <KnowledgeSectionTemplate title={t('knowledge.nav.compilation')}>
      <div
        key={id}
        className="mx-auto w-full max-w-6xl space-y-space-lg p-space-md text-sm text-fg"
      >
        <p className="text-fg-muted">{t('knowledge.compilation.subtitle')}</p>
        <LinkedMethod dataset={id} />
        <CompilationSearch id={id} />
        <DocumentOutline id={id} />
        <div className="grid min-w-0 grid-cols-1 gap-space-xl">
          <Results id={id} />
          <Templates id={id} />
        </div>
      </div>
    </KnowledgeSectionTemplate>
  )
}

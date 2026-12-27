import { useTranslation } from 'react-i18next'
import { DocumentOutline } from './document-outline'
import { Templates } from './templates'

/** Which documents the results are written from, and by which rules. */
export function Setup({ id }: { id: string }) {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-3xl space-y-space-xl px-space-md py-space-lg text-sm text-fg sm:px-space-lg">
      <p className="text-fg-muted">{t('knowledge.compilation.subtitle')}</p>
      <Templates id={id} />
      <DocumentOutline id={id} />
    </div>
  )
}

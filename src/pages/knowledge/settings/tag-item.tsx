'use client'

import { useTranslation } from 'react-i18next'
import { useFormContext } from 'react-hook-form'
import { StackedField } from '@/components/forms/stacked-field'
import { KnowledgeBaseSelector } from '@/components/knowledge/KnowledgeBaseSelector'
import { FormField } from '@/components/ui/form'
import { useFetchKnowledgeList } from '@/hooks/use-knowledge-request'
import { DocumentParserType } from '@/types/document-parser'

const NO_KNOWLEDGE_BASES: never[] = []

/** The tag sets whose tags are put on this knowledge base's chunks. */
export function TagSetItem() {
  const { t } = useTranslation()
  const form = useFormContext()
  // Whether there is any tag set at all; the picker loads them when opened.
  const { total, isLoading, isError } = useFetchKnowledgeList({
    page_size: 1,
    parser_id: DocumentParserType.Tag,
  })
  const none = total === 0 && !isLoading && !isError

  return (
    <FormField
      control={form.control}
      name="parser_config.tag_kb_ids"
      render={({ field }) => (
        <StackedField
          label={t('knowledge.settings.fields.tagSet')}
          hint={t(
            none
              ? 'knowledge.settings.fields.tagSetTip'
              : 'knowledge.settings.fields.tagSetHint',
          )}
          details={
            <>
              <p>{t('knowledge.settings.fields.tagSetTooltip1')}</p>
              <p>{t('knowledge.settings.fields.tagSetTooltip2')}</p>
            </>
          }
        >
          <KnowledgeBaseSelector
            parserId={DocumentParserType.Tag}
            showLabel={false}
            knowledgeBases={NO_KNOWLEDGE_BASES}
            selectedIds={Array.isArray(field.value) ? field.value : []}
            onChange={field.onChange}
            ref={field.ref}
            placeholder={t('knowledge.settings.fields.tagSetPlaceholder')}
            searchPlaceholder={t(
              'knowledge.settings.fields.tagSetSearchPlaceholder',
            )}
            emptyText={t('knowledge.settings.fields.tagSetEmpty')}
          />
        </StackedField>
      )}
    />
  )
}

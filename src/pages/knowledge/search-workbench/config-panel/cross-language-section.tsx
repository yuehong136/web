import { useLanguageOptions } from '@/hooks/use-language-options'
import * as React from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { MultiSelectWithSearch } from '@/components/ui/multi-select-with-search'

import { searchLanguageOptions } from '@/constants/retrieval-languages'

interface CrossLanguageSectionProps {
  selectedLanguages: string[]
  onChange: (next: string[]) => void
}

export const CrossLanguageSection: React.FC<CrossLanguageSectionProps> = ({
  selectedLanguages,
  onChange,
}) => {
  const { t } = useTranslation()
  const languageOptions = useLanguageOptions(searchLanguageOptions)
  const id = React.useId()
  const helpId = React.useId()

  return (
    <div>
      <Label
        htmlFor={id}
        className="mb-2 block text-xs font-medium text-fg-muted"
      >
        {t('knowledge.search.config.crossLanguage')}
        {selectedLanguages.length > 0 && (
          <Badge className="ml-2 text-xs">
            {t('knowledge.search.config.languageCount', {
              count: selectedLanguages.length,
            })}
          </Badge>
        )}
      </Label>
      <MultiSelectWithSearch
        id={id}
        aria-describedby={helpId}
        options={languageOptions}
        value={selectedLanguages}
        onChange={onChange}
        placeholder={t('knowledge.search.config.languagePlaceholder')}
        emptyText={t('knowledge.search.config.languageEmpty')}
        allowClear
        maxDisplayItems={100}
        triggerClassName="min-h-10 bg-surface hover:bg-surface focus-visible:border-line-focus focus-visible:bg-surface focus-visible:ring-accent-soft"
      />

      <div id={helpId} className="mt-1 text-xs text-fg-subtle">
        {t('knowledge.search.config.languageHelp')}
      </div>
    </div>
  )
}

import * as React from 'react'
import { useTranslation } from 'react-i18next'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'

import { Button } from '@/components/ui/button'
import type { LLMModel, MetadataCondition } from '@/types/api'
import type {
  MetadataFilterMode,
  MetadataSemiAutoField,
} from '@/components/chat/MetadataFilter'

import { getMetadataFilterIssue } from '../adapters/metadata-filter'
import type { SearchConfigState } from '../types'

import { AdvancedParamsSection } from './advanced-params-section'
import { CrossLanguageSection } from './cross-language-section'
import { MetadataSection } from './metadata-section'
import { SearchModeSection, useSearchModeOptions } from './search-mode-section'

interface ConfigPanelSheetProps {
  open: boolean
  onClose: () => void
  onApply: (config: SearchConfigState) => void
  initialConfig: SearchConfigState
  textOnly?: boolean

  advancedOpen: boolean
  onToggleAdvanced: () => void

  rerankModels: LLMModel[]
  rerankLoading: boolean
  rerankError?: string
  onRetryModels?: () => unknown
  metadataFields: string[]
  metadataFieldsLoading: boolean
  metadataFieldsError: boolean
  onRetryMetadataFields: () => void
}

const cloneConfig = (config: SearchConfigState): SearchConfigState => ({
  searchParams: { ...config.searchParams },
  searchMode: { ...config.searchMode },
  pageSize: config.pageSize,
  selectedLanguages: [...config.selectedLanguages],
  metadataMode: config.metadataMode,
  metadataCondition: {
    ...config.metadataCondition,
    conditions: (config.metadataCondition.conditions || []).map(
      (condition) => ({ ...condition }),
    ),
  },
  metadataSemiAutoFields: config.metadataSemiAutoFields.map((field) => ({
    ...field,
  })),
  activeMetaDataFilter: config.activeMetaDataFilter,
})

export const ConfigPanelSheet: React.FC<ConfigPanelSheetProps> = (props) => {
  const { t } = useTranslation()
  const options = useSearchModeOptions()
  const { open, onClose, onApply } = props
  const [draft, setDraft] = React.useState<SearchConfigState>(() =>
    cloneConfig(props.initialConfig),
  )
  const wasOpenRef = React.useRef(false)

  React.useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraft(cloneConfig(props.initialConfig))
    }
    wasOpenRef.current = open
  }, [open, props.initialConfig])

  const updateDraft = React.useCallback(
    (updater: (current: SearchConfigState) => SearchConfigState) => {
      setDraft((current) => updater(current))
    },
    [],
  )

  const searchModeLabel =
    options.find((option) => option.value === draft.searchMode.type)?.label ||
    t('knowledge.search.config.fallbackMode')

  const metadataIssue = getMetadataFilterIssue(draft)

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[28rem]">
        <div className="border-b border-line px-space-lg py-space-base pr-space-2xl">
          <SheetTitle>{t('knowledge.search.configTitle')}</SheetTitle>
          <SheetDescription>
            {t('knowledge.search.currentMode', { mode: searchModeLabel })}
          </SheetDescription>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 space-y-space-xl overflow-y-auto px-space-lg py-space-lg">
          {props.textOnly ? (
            <p className="text-sm text-fg-muted">
              {t('knowledge.search.config.textOnly')}
            </p>
          ) : (
            <SearchModeSection
              searchMode={draft.searchMode}
              onSearchModeChange={(searchMode) =>
                updateDraft((current) => ({ ...current, searchMode }))
              }
            />
          )}

          <AdvancedParamsSection
            textOnly={props.textOnly}
            open={props.advancedOpen}
            onToggle={props.onToggleAdvanced}
            pageSize={draft.pageSize}
            onPageSizeChange={(pageSize) =>
              updateDraft((current) => ({ ...current, pageSize }))
            }
            searchParams={draft.searchParams}
            onSearchParamsChange={(searchParams) =>
              updateDraft((current) => ({ ...current, searchParams }))
            }
            rerankModels={props.rerankModels}
            rerankLoading={props.rerankLoading}
            rerankError={props.rerankError}
            onRetryModels={props.onRetryModels}
            onSelectRerank={(modelId) =>
              updateDraft((current) => ({
                ...current,
                searchParams: { ...current.searchParams, rerank_id: modelId },
              }))
            }
          />

          {props.advancedOpen && (
            <>
              <CrossLanguageSection
                selectedLanguages={draft.selectedLanguages}
                onChange={(selectedLanguages) =>
                  updateDraft((current) => ({
                    ...current,
                    selectedLanguages,
                  }))
                }
              />

              <MetadataSection
                metadataMode={draft.metadataMode}
                onModeChange={(metadataMode: MetadataFilterMode) =>
                  updateDraft((current) => ({ ...current, metadataMode }))
                }
                metadataCondition={draft.metadataCondition as MetadataCondition}
                onConditionChange={(metadataCondition: MetadataCondition) =>
                  updateDraft((current) => ({ ...current, metadataCondition }))
                }
                metadataSemiAutoFields={
                  draft.metadataSemiAutoFields as MetadataSemiAutoField[]
                }
                onSemiAutoFieldsChange={(
                  metadataSemiAutoFields: MetadataSemiAutoField[],
                ) =>
                  updateDraft((current) => ({
                    ...current,
                    metadataSemiAutoFields,
                  }))
                }
                metadataFields={props.metadataFields}
                loading={props.metadataFieldsLoading}
                error={props.metadataFieldsError}
                onRetry={props.onRetryMetadataFields}
              />
            </>
          )}
        </div>

        <div className="border-t border-line bg-surface px-space-lg py-space-base">
          {metadataIssue && (
            <p role="alert" className="mb-space-sm text-sm text-danger-fg">
              {t(`knowledge.search.metadataFilter.validation.${metadataIssue}`)}
            </p>
          )}
          <div className="flex justify-end gap-space-sm">
            <Button variant="outline" onClick={onClose}>
              {t('knowledge.common.cancel')}
            </Button>
            <Button
              disabled={Boolean(metadataIssue)}
              onClick={() => onApply(cloneConfig(draft))}
            >
              {t('knowledge.search.applyConfig')}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

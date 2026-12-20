import * as React from 'react'
import { Label } from '@/components/ui/label'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp, Settings as SettingsIcon } from 'lucide-react'

import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { SliderWithInput } from '@/components/ui/slider-with-input'
import { RerankModelSelector } from '@/components/knowledge/RerankModelSelector'
import type { LLMModel } from '@/types/api'

import type { SearchParams } from '../types'

interface AdvancedParamsSectionProps {
  open: boolean
  textOnly?: boolean
  onToggle: () => void
  pageSize: number
  onPageSizeChange: (size: number) => void
  searchParams: SearchParams
  onSearchParamsChange: (next: SearchParams) => void
  rerankModels: LLMModel[]
  rerankLoading: boolean
  rerankError?: string
  onRetryModels?: () => unknown
  onSelectRerank: (id: string | null) => void
}

export const AdvancedParamsSection: React.FC<AdvancedParamsSectionProps> = ({
  open,
  textOnly,
  onToggle,
  pageSize,
  onPageSizeChange,
  searchParams,
  onSearchParamsChange,
  rerankModels,
  rerankLoading,
  rerankError,
  onRetryModels,
  onSelectRerank,
}) => {
  const { t } = useTranslation()
  const sizeId = React.useId()

  const updateParam = <K extends keyof SearchParams>(
    key: K,
    value: SearchParams[K],
  ) => {
    onSearchParamsChange({ ...searchParams, [key]: value })
  }

  return (
    <section className="border-t border-line pt-space-lg">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="mb-space-base flex w-full items-center justify-between text-sm font-semibold text-fg"
      >
        <span className="flex items-center gap-space-xs">
          <SettingsIcon className="h-4 w-4 text-fg-muted" />
          {t('knowledge.search.config.advanced')}
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
      </button>

      {open && (
        <div className="space-y-space-lg">
          <div className="grid grid-cols-2 gap-space-base">
            <div>
              <Label
                htmlFor={sizeId}
                className="mb-1 block text-xs font-medium text-fg-muted"
              >
                {t('knowledge.search.topResults')}
              </Label>
              <Input
                id={sizeId}
                type="number"
                min="1"
                max="100"
                value={pageSize}
                onChange={(event) => {
                  const nextSize = Math.min(
                    100,
                    Math.max(1, Number(event.target.value) || 1),
                  )
                  onPageSizeChange(nextSize)
                }}
                className="h-8 text-xs"
              />
            </div>

            <SliderWithInput
              label={t('knowledge.search.config.similarityThreshold')}
              tooltip={t('knowledge.search.config.similarityThresholdTooltip')}
              value={searchParams.similarity_threshold}
              onChange={(value) =>
                updateParam('similarity_threshold', Number(value.toFixed(2)))
              }
              min={0}
              max={1}
              step={0.01}
              precision={2}
              showSwitch={false}
            />
          </div>

          <div className="space-y-4">
            {!textOnly && (
              <SliderWithInput
                label={t('knowledge.search.config.vectorSimilarityWeight')}
                tooltip={t(
                  'knowledge.search.config.vectorSimilarityWeightTooltip',
                )}
                value={searchParams.vector_similarity_weight}
                onChange={(value) =>
                  updateParam(
                    'vector_similarity_weight',
                    Number(value.toFixed(2)),
                  )
                }
                min={0}
                max={1}
                step={0.01}
                precision={2}
                showSwitch={false}
              />
            )}

            <SliderWithInput
              label="Top-K"
              tooltip={t('knowledge.search.config.topKTooltip')}
              value={searchParams.top_k}
              onChange={(value) =>
                updateParam('top_k', Math.max(1, Math.round(value)))
              }
              min={1}
              max={2048}
              step={1}
              showSwitch={false}
              inputOnly
              inputWidth={96}
            />
          </div>

          <div>
            <RerankModelSelector
              models={rerankModels}
              selectedModelId={searchParams.rerank_id}
              onSelect={onSelectRerank}
              loading={rerankLoading}
              error={rerankError}
              onRetry={onRetryModels}
            />
          </div>

          <div className="grid grid-cols-1 gap-space-sm">
            <Label className="flex cursor-pointer items-center gap-space-xs">
              <Checkbox
                checked={searchParams.use_kg}
                onCheckedChange={(checked) =>
                  updateParam('use_kg', Boolean(checked))
                }
              />
              <span className="text-xs text-fg-muted">
                {t('knowledge.search.config.useKg')}
              </span>
            </Label>

            <Label
              className="flex cursor-pointer items-center gap-space-xs"
              title={t('chat.settings.tocEnhanceTip')}
            >
              <Checkbox
                checked={searchParams.toc_enhance}
                onCheckedChange={(checked) =>
                  updateParam('toc_enhance', Boolean(checked))
                }
              />
              <span className="text-xs text-fg-muted">
                {t('chat.settings.tocEnhance')}
              </span>
            </Label>

            <Label className="flex cursor-pointer items-center gap-space-xs">
              <Checkbox
                checked={searchParams.highlight}
                onCheckedChange={(checked) =>
                  updateParam('highlight', Boolean(checked))
                }
              />
              <span className="text-xs text-fg-muted">
                {t('knowledge.search.config.highlight')}
              </span>
            </Label>

            <Label className="flex cursor-pointer items-center gap-space-xs">
              <Checkbox
                checked={searchParams.keyword}
                onCheckedChange={(checked) =>
                  updateParam('keyword', Boolean(checked))
                }
              />
              <span className="text-xs text-fg-muted">
                {t('knowledge.search.config.keyword')}
              </span>
            </Label>
          </div>
        </div>
      )}
    </section>
  )
}

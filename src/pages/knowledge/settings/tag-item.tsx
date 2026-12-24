'use client'

import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { cn } from '@/lib/utils'
import { KnowledgeBaseSelector } from '@/components/knowledge/KnowledgeBaseSelector'
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form'
import { SliderInputFormField } from '@/components/forms/SliderInputFormField'
import { useFetchKnowledgeList } from '@/hooks/use-knowledge-request'
import { DocumentParserType } from '@/types/document-parser'

const NO_KNOWLEDGE_BASES: never[] = []

// 标签知识库选择组件
interface TagSetItemProps {
  name?: string
  className?: string
}

export function TagSetItem({
  name = 'parser_config.tag_kb_ids',
  className,
}: TagSetItemProps) {
  const { t } = useTranslation()
  const form = useFormContext()
  // Whether there is any tag set at all; the picker loads them when opened.
  const { total, isLoading, isError } = useFetchKnowledgeList({
    page_size: 1,
    parser_id: DocumentParserType.Tag,
  })

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => {
        const selectedValues: string[] = Array.isArray(field.value)
          ? field.value
          : []

        return (
          <FormItem
            className={cn('flex items-center gap-1 space-y-0', className)}
          >
            <FormLabel
              tooltip={
                <div>
                  <p>{t('knowledge.settings.fields.tagSetTooltip1')}</p>
                  <p className="mt-1">
                    {t('knowledge.settings.fields.tagSetTooltip2')}
                  </p>
                </div>
              }
              className="w-1/4 shrink-0 text-sm text-fg-muted"
            >
              {t('knowledge.settings.fields.tagSet')}
            </FormLabel>
            <div className="w-3/4">
              <FormControl>
                <KnowledgeBaseSelector
                  parserId={DocumentParserType.Tag}
                  showLabel={false}
                  knowledgeBases={NO_KNOWLEDGE_BASES}
                  selectedIds={selectedValues}
                  onChange={field.onChange}
                  ref={field.ref}
                  placeholder={t('knowledge.settings.fields.tagSetPlaceholder')}
                  searchPlaceholder={t(
                    'knowledge.settings.fields.tagSetSearchPlaceholder',
                  )}
                  emptyText={t('knowledge.settings.fields.tagSetEmpty')}
                />
              </FormControl>
              {total === 0 && !isLoading && !isError && (
                <p className="mt-1 text-xs text-fg-subtle">
                  {t('knowledge.settings.fields.tagSetTip')}
                </p>
              )}
            </div>
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
}

// TopN 标签数量组件
interface TopNTagsItemProps {
  name?: string
  className?: string
}

export function TopNTagsItem({
  name = 'parser_config.topn_tags',
  className,
}: TopNTagsItemProps) {
  const { t } = useTranslation()

  return (
    <SliderInputFormField
      name={name}
      label={t('knowledge.settings.fields.topNTags')}
      tooltip={t('knowledge.settings.fields.topNTagsTooltip')}
      min={1}
      max={10}
      step={1}
      defaultValue={3}
      layout="horizontal"
      className={className}
    />
  )
}

// 标签管理组合组件
interface TagItemsProps {
  className?: string
}

export function TagItems({ className }: TagItemsProps) {
  const form = useFormContext()

  const tagKbIds = useWatch({
    control: form.control,
    name: 'parser_config.tag_kb_ids',
  })

  const hasSelectedTags = Array.isArray(tagKbIds) && tagKbIds.length > 0

  return (
    <div className={cn('space-y-4', className)}>
      <TagSetItem />
      {hasSelectedTags && <TopNTagsItem />}
    </div>
  )
}

'use client'

import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { FormField } from '@/components/ui/form'
import { summaryDefaults } from '@/lib/knowledge/raptor-config'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { DefaultRaptorPrompt, RaptorScopeOptions } from '@/types/knowledge-form'
import { NumberField } from './KnowledgeFormFields'
import { StackedField, SwitchField } from './stacked-field'

export function RaptorSwitchField() {
  const { t } = useTranslation()
  return (
    <SwitchField
      name="parser_config.raptor.use_raptor"
      label={t('knowledge.settings.raptor.enable')}
      hint={t('knowledge.settings.raptor.enableHint')}
      details={t('knowledge.settings.raptor.enableTooltip')}
    />
  )
}

/** How the summaries are made. All but the scope only while RAPTOR is on. */
export function RaptorOptionFields() {
  const { t } = useTranslation()
  const id = useId()
  const form = useFormContext()
  const enabled = useWatch({
    control: form.control,
    name: 'parser_config.raptor.use_raptor',
  })
  const text = (key: string) => t(`knowledge.settings.raptor.${key}`)

  return (
    <fieldset
      aria-labelledby={id}
      className="min-w-0 space-y-space-lg border-t border-line-subtle pt-space-md"
    >
      <p id={id} className="text-xs font-medium text-fg-subtle">
        {text('options')}
      </p>
      <FormField
        control={form.control}
        name="parser_config.raptor.scope"
        render={({ field }) => (
          <StackedField label={text('scope')} hint={text('scopeHint')}>
            <SegmentedControl
              aria-label={text('scope')}
              value={field.value}
              onValueChange={field.onChange}
              options={RaptorScopeOptions.map(({ value }) => ({
                value,
                label: t(`knowledge.settings.options.raptorScope.${value}`),
              }))}
            />
          </StackedField>
        )}
      />
      {enabled && (
        <>
          <FormField
            control={form.control}
            name="parser_config.raptor.prompt"
            render={({ field }) => (
              <StackedField label={text('prompt')} hint={text('promptHint')}>
                <Textarea
                  {...field}
                  value={
                    field.value === undefined ||
                    field.value === DefaultRaptorPrompt
                      ? text('defaultPrompt')
                      : field.value
                  }
                  placeholder={text('promptPlaceholder')}
                  rows={6}
                  className="resize-y font-mono text-xs"
                />
              </StackedField>
            )}
          />
          <NumberField
            name="parser_config.raptor.max_token"
            copy="raptor.maxToken"
            details={false}
            min={512}
            max={2048}
            defaultValue={summaryDefaults.max_token}
          />
          <NumberField
            name="parser_config.raptor.clustering_threshold"
            copy="raptor.clusteringThreshold"
            details={false}
            max={1}
            step={0.01}
            defaultValue={summaryDefaults.clustering_threshold}
          />
          <NumberField
            name="parser_config.raptor.clustering_ratio"
            copy="raptor.clusteringRatio"
            details={false}
            max={1}
            step={0.01}
            defaultValue={summaryDefaults.clustering_ratio}
          />
        </>
      )}
    </fieldset>
  )
}

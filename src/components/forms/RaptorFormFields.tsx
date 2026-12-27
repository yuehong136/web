'use client'

import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { Shuffle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { DefaultRaptorPrompt, RaptorScopeOptions } from '@/types/knowledge-form'
import { NumberField } from './KnowledgeFormFields'
import {
  FieldHelp,
  StackedField,
  stackedLabelClass,
  SwitchField,
} from './stacked-field'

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
                    !field.value || field.value === DefaultRaptorPrompt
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
            max={2048}
            defaultValue={256}
          />
          <NumberField
            name="parser_config.raptor.threshold"
            copy="raptor.threshold"
            max={1}
            step={0.01}
            defaultValue={0.1}
          />
          <FormField
            control={form.control}
            name="parser_config.raptor.ext.clustering_method"
            render={({ field }) => (
              <StackedField
                label={text('clusteringMethod')}
                hint={text('clusteringMethodTooltip')}
              >
                <SegmentedControl
                  aria-label={text('clusteringMethod')}
                  value={field.value ?? 'gmm'}
                  onValueChange={field.onChange}
                  options={['gmm', 'ahc'].map((method) => ({
                    value: method,
                    label: method.toUpperCase(),
                  }))}
                />
              </StackedField>
            )}
          />
          <NumberField
            name="parser_config.raptor.max_cluster"
            copy="raptor.maxCluster"
            details={false}
            min={1}
            max={1024}
            defaultValue={64}
          />
          <FormField
            control={form.control}
            name="parser_config.raptor.random_seed"
            render={({ field }) => (
              <FormItem className="space-y-space-sm">
                <FormLabel className={stackedLabelClass}>
                  {text('randomSeed')}
                </FormLabel>
                <div className="flex items-center gap-space-sm">
                  <FormControl>
                    <Input
                      type="number"
                      {...field}
                      value={field.value ?? 0}
                      onChange={(event) =>
                        field.onChange(parseInt(event.target.value) || 0)
                      }
                      className="w-32"
                    />
                  </FormControl>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      form.setValue(
                        'parser_config.raptor.random_seed',
                        Math.floor(Math.random() * 10000),
                      )
                    }
                  >
                    <Shuffle aria-hidden="true" />
                    {text('randomSeedTitle')}
                  </Button>
                </div>
                <FieldHelp
                  label={text('randomSeed')}
                  hint={text('randomSeedHint')}
                />
              </FormItem>
            )}
          />
        </>
      )}
    </fieldset>
  )
}

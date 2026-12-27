'use client'

import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { FormField } from '@/components/ui/form'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { TagEditor } from '@/components/ui/tag-editor'
import { GraphRagMethodOptions } from '@/types/knowledge-form'
import { NumberField } from './KnowledgeFormFields'
import { StackedField, SwitchField } from './stacked-field'

const METHOD_NOTES = [
  ['Light', 'methodTooltipLight'],
  ['General', 'methodTooltipGeneral'],
  ['NER', 'methodTooltipNer'],
] as const

/** The knowledge graph: on or off, and how it is built while it is on. */
export function GraphRagFormFields() {
  const { t } = useTranslation()
  const form = useFormContext()
  const [enabled, method] = useWatch({
    control: form.control,
    name: [
      'parser_config.graphrag.use_graphrag',
      'parser_config.graphrag.method',
    ],
  })
  const text = (key: string) => t(`knowledge.settings.graphrag.${key}`)

  return (
    <div>
      <SwitchField
        name="parser_config.graphrag.use_graphrag"
        label={text('enable')}
        hint={text('enableHint')}
        details={text('enableTooltip')}
      />
      <Collapsible open={!!enabled}>
        <CollapsibleContent className="pt-space-md">
          <div className="space-y-space-md border-l border-line pl-space-md">
            <FormField
              control={form.control}
              name="parser_config.graphrag.entity_types"
              render={({ field }) => (
                <StackedField
                  required
                  label={text('entityTypes')}
                  hint={text('entityTypesHint')}
                >
                  <fieldset aria-label={text('entityTypes')}>
                    <TagEditor
                      value={field.value ?? []}
                      // In lower case, as the default types are.
                      onChange={(types) =>
                        field.onChange([
                          ...new Set(types.map((type) => type.toLowerCase())),
                        ])
                      }
                    />
                  </fieldset>
                </StackedField>
              )}
            />
            <FormField
              control={form.control}
              name="parser_config.graphrag.method"
              render={({ field }) => (
                <StackedField
                  label={text('method')}
                  hint={text(`methodHint.${field.value ?? 'light'}`)}
                  details={METHOD_NOTES.map(([name, key]) => (
                    <p key={name}>
                      <strong className="font-medium text-fg">{name}</strong>{' '}
                      {text(key)}
                    </p>
                  ))}
                >
                  <SelectWithSearch
                    value={field.value}
                    onChange={field.onChange}
                    options={GraphRagMethodOptions.map((option) => ({
                      ...option,
                    }))}
                    placeholder={text('methodPlaceholder')}
                  />
                </StackedField>
              )}
            />
            <NumberField
              name="parser_config.graphrag.batch_chunk_token_size"
              copy="graphrag.batchChunkTokenSize"
              min={512}
              max={8196}
              defaultValue={4096}
              disabled={method === 'ner'}
            />
            <SwitchField
              name="parser_config.graphrag.resolution"
              label={text('resolution')}
              hint={text('resolutionHint')}
            />
            <SwitchField
              name="parser_config.graphrag.community"
              label={text('community')}
              hint={text('communityHint')}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

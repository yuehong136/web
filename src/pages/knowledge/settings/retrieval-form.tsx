import { useTranslation } from 'react-i18next'
import { GraphRagFormFields } from '@/components/forms/GraphRagFormFields'
import {
  EmbeddingModelFormField,
  PageRankFormField,
} from '@/components/forms/KnowledgeFormFields'
import {
  RaptorOptionFields,
  RaptorSwitchField,
} from '@/components/forms/RaptorFormFields'
import { modelOptions } from '@/components/models/model-select-options'
import type { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { DefaultRaptorPrompt } from '@/types/knowledge-form'
import { AdvancedOptions } from './advanced-options'
import { LLMModelItem } from './configuration/common-item'
import { TagSetItem } from './tag-item'

/** What the service writes into a new knowledge base. */
const SERVICE_PROMPT =
  'Please summarize the following paragraphs. Be careful with the numbers, do not make things up. Paragraphs as following:\n      {cluster_content}\nThe above is the content you need to summarize.'

const RAPTOR = 'parser_config.raptor'

/** How the chunks are found again. */
export function RetrievalForm({
  models: { myLLMs, isLoading, isError, refetch },
}: {
  models: ReturnType<typeof useFetchMyLLMs>
}) {
  const { t } = useTranslation()
  const models = modelOptions(myLLMs, ['embedding'])
  const raptor = (field: string, copy: string) => ({
    name: `${RAPTOR}.${field}`,
    label: `RAPTOR ${t(`knowledge.settings.raptor.${copy}`)}`,
    when: `${RAPTOR}.use_raptor`,
  })

  return (
    <>
      <EmbeddingModelFormField
        options={models.options}
        knownOptions={models.knownOptions}
        error={isError}
        onRetry={refetch}
        loading={isLoading}
      />
      <LLMModelItem />
      <GraphRagFormFields />
      <RaptorSwitchField />
      <AdvancedOptions
        options={[
          {
            name: 'parser_config.tag_kb_ids',
            label: t('knowledge.settings.fields.tagSet'),
            show: (value) => String((value as string[]).length),
          },
          { name: 'pagerank', label: t('knowledge.settings.fields.pageRank') },
          {
            ...raptor('scope', 'scope'),
            when: undefined,
            show: (value) =>
              t(`knowledge.settings.options.raptorScope.${String(value)}`),
          },
          {
            ...raptor('prompt', 'prompt'),
            standard: [
              '',
              DefaultRaptorPrompt,
              SERVICE_PROMPT,
              t('knowledge.settings.raptor.defaultPrompt'),
            ],
          },
          raptor('max_token', 'maxToken'),
          raptor('threshold', 'threshold'),
          {
            ...raptor('ext.clustering_method', 'clusteringMethod'),
            standard: ['gmm'],
            show: (value) => String(value).toUpperCase(),
          },
          raptor('max_cluster', 'maxCluster'),
          raptor('random_seed', 'randomSeed'),
        ]}
      >
        <TagSetItem />
        <PageRankFormField />
        <RaptorOptionFields />
      </AdvancedOptions>
    </>
  )
}

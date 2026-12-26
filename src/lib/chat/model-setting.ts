import { modelIdSchema } from '@/api/llm-provider-types'
import {
  isLLMModelEnabled,
  findLLMModel,
  getLLMModelValue,
  type MyLLMProvider,
} from '@/stores/model'

/** Resolve only configured, enabled chat models; never guess from a model name. */
export function chatModelSetting(
  providers: MyLLMProvider,
  value: string,
): { reference: string; model_type: 'chat' | 'image2text' } {
  const selected = findLLMModel(providers, value, true)
  if (!selected) throw new Error('chat-model-unavailable')
  const { model, provider } = selected
  const reference = getLLMModelValue(model, provider)
  const matches = providers[provider].llm.filter(
    (row) =>
      (row.type === 'chat' || row.type === 'image2text') &&
      isLLMModelEnabled(row) &&
      getLLMModelValue(row, provider) === reference,
  )
  if (!matches.length) throw new Error('chat-model-unavailable')
  return {
    // Only a tenant registration can replace the supplied reference on save.
    reference: modelIdSchema.safeParse(reference).success ? reference : value,
    model_type: matches.some((model) => model.type === 'image2text')
      ? 'image2text'
      : 'chat',
  }
}

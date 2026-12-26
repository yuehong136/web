import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { useDefaultModelReference } from '@/hooks/use-model-provider-request'
import { findFirstEnabledModelByType } from '@/stores/model'

/**
 * The model Home starts with while none is chosen: the default for chats, or
 * the first enabled one. Null when there is none, undefined while the lists
 * are still being read.
 */
export function useStartingModel(): string | null | undefined {
  const { myLLMs, isLoading, isPending, isError } = useFetchMyLLMs()
  const fallback = useDefaultModelReference('chat')
  if (isError || fallback.isError) return null
  if (isLoading || isPending || fallback.isPending) return undefined
  return (
    fallback.reference || findFirstEnabledModelByType(myLLMs, 'chat') || null
  )
}

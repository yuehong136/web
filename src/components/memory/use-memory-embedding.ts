import { useModelOwner } from '@/hooks/model-owner'
import { useDefaultModelRequest } from '@/hooks/use-default-model-request'

/** The shared endpoint is available only when the bank owner's default selects it. */
export function useMemoryEmbedding() {
  const { tenantId } = useModelOwner()
  const { tenantInfo, builtinEmbedding, isError } = useDefaultModelRequest()
  if (
    isError ||
    !tenantInfo ||
    !builtinEmbedding ||
    (tenantId !== undefined && tenantId !== tenantInfo.tenant_id) ||
    tenantInfo.embd_id !== builtinEmbedding + '@Builtin'
  ) {
    return undefined
  }
  return builtinEmbedding
}

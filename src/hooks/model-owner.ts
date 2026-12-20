import { useAuthStore } from '@/stores/auth'
import { createContext, useContext } from 'react'

// undefined selects the account inventory. null means the asset is still loading.
export const ModelOwner = createContext<string | null | undefined>(undefined)

export function modelOwnerKey(owner?: string | null) {
  return owner === undefined ? [] : ['owner', owner]
}

export function useModelOwner() {
  const owner = useContext(ModelOwner)
  return {
    tenantId: owner,
    enabled: owner !== null,
    scope: owner ? { owner_tenant_id: owner } : undefined,
    key: modelOwnerKey(owner),
  }
}

export function useSharedModelOwner() {
  const owner = useContext(ModelOwner)
  const user = useAuthStore((state) => state.user)
  return owner !== undefined && owner !== user?.id && owner !== user?.tenant_id
}

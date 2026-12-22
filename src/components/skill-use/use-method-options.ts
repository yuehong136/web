import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth'
import { getMethodOptions } from '@/api/skill-options'
import type { methodLabels } from '@/locales/en-US/skill-use'

export type UseLabel = keyof typeof methodLabels
export function useSkillText() {
  const { t } = useTranslation()
  return (key: UseLabel, values?: Record<string, number | string>) =>
    t('skills.use.' + key, values ?? {})
}
export function useMethodOwner() {
  return useAuthStore(({ user, tenant }) =>
    user?.id ? `${user.id}:${tenant?.id ?? user.tenant_id ?? ''}` : '',
  )
}
export function useMethodOptions() {
  const owner = useMethodOwner()
  return useQuery({
    enabled: !!owner,
    queryKey: ['method-use', owner, 'options'],
    queryFn: ({ signal }) => getMethodOptions(signal),
    staleTime: 30000,
    gcTime: 30000,
    retry: false,
  })
}

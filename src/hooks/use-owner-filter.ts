import { useTranslation } from 'react-i18next'
import type { FilterDefinition } from '@/components/patterns'
import { useAuthStore } from '@/stores/auth'
import { TenantRole } from '@/types/team'
import { useFetchJoinedTeams } from './use-team-request'

/** Use the workbench's team list so options survive filtering, paging and empty results. */
export function useOwnerFilter(value: string[]): FilterDefinition {
  const { t } = useTranslation()
  const userId = useAuthStore((state) => state.user?.id)
  const { joinedTeams } = useFetchJoinedTeams()
  const owners = new Map<string, string>()
  if (userId) owners.set(userId, t('common.ownerSelf'))
  for (const team of joinedTeams) {
    if (team.role === TenantRole.Invite || team.tenant_id === userId) continue
    owners.set(team.tenant_id, team.nickname || team.tenant_id)
  }
  // A removed membership must still be visible and individually removable.
  for (const id of value) if (!owners.has(id)) owners.set(id, id)
  return {
    key: 'owner',
    label: t('common.owner'),
    value,
    options: Array.from(owners, ([id, label]) => ({ value: id, label })),
  }
}

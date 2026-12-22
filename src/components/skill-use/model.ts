import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth'
import { APIError } from '@/api/client'
import { skillUse } from '@/api/skill-use'
import {
  addressOf,
  type MethodHost,
  type MethodAddress,
  type MethodUse,
  type MethodPreview,
} from '@/api/skill-use-contract'
import type { methodLabels } from '@/locales/en-US/skill-use'

export type UseLabel = keyof typeof methodLabels
export function useSkillText() {
  const { t } = useTranslation()
  return (key: UseLabel, values?: Record<string, number | string>) =>
    t('skills.use.' + key, values ?? {})
}
type Translate = ReturnType<typeof useSkillText>
export function skillName(tx: Translate, address: MethodAddress, name: string) {
  const key = address.skill_id
  return address.provider === 'studio' &&
    address.space_id === 'builtin' &&
    (key === 'push' || key === 'drift' || key === 'reveal' || key === 'cover')
    ? tx(key)
    : name
}
export function methodIssue(e: unknown): UseLabel {
  if (e instanceof APIError) {
    if ([401, 403, 404, 409].includes(e.status)) return 'gone'
    if (e.status === 413) return 'tooLong'
  }
  return 'failed'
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
    queryFn: ({ signal }) => skillUse.options(signal),
    staleTime: 30000,
    gcTime: 30000,
    retry: false,
  })
}

export type Choice = { use: MethodUse; name: string; tool?: string }
export function selection(p: MethodPreview, implicit: boolean): Choice {
  return {
    name: p.name,
    use: {
      pin: p.pin,
      implicit,
      files:
        'references' in p.context
          ? p.context.references.map((r) => r.path)
          : [],
    },
    tool: 'operation' in p.context ? p.context.operation.tool : undefined,
  }
}
// A preview can lose access independently of session or query cache.
export function sourceChecks(live: boolean) {
  return {
    staleTime: 0,
    refetchOnWindowFocus: live ? ('always' as const) : false,
    refetchInterval: live ? 15_000 : (false as const),
  }
}
export function useDisclosure(
  host: MethodHost,
  picks: MethodUse[],
  verify?: (item: MethodPreview) => Promise<void>,
) {
  const owner = useMethodOwner()
  const instance = useId()
  const result = useQuery({
    enabled: !!owner && !!picks.length,
    queryKey: ['method-use', owner, instance, host, picks],
    queryFn: ({ signal }) =>
      Promise.all(
        picks.map(async ({ pin, files, implicit }) => {
          const item = await skillUse.preview(
            {
              host,
              address: addressOf(pin),
              expected: pin,
              files,
              implicit,
            },
            signal,
          )
          await verify?.(item)
          return item
        }),
      ),
    gcTime: 0,
    retry: false,
    ...sourceChecks(
      !!verify || picks.some((p) => p.pin.provider === 'knowledge'),
    ),
  })
  return {
    data: result.isError ? undefined : result.data,
    error: result.error,
    isFetching: result.isFetching,
    refetch: result.refetch,
  }
}

import { useLayoutEffect, useRef, useState } from 'react'
import { APIError } from '@/api/client'
import { modelProvidersAPI } from '@/api/llm-providers'
import type { TenantModel } from '@/api/llm-provider-types'
import { useModelProviderMutation } from '@/hooks/use-model-provider-mutation'

export type ProbeStatus = 'queued' | 'checking' | 'success' | 'fail'
type Progress = Record<string, ProbeStatus>

export async function checkVisibleModels(
  models: TenantModel[],
  controller: AbortController,
  current: () => boolean,
  update: (id: string, status: ProbeStatus) => void,
) {
  let next = 0
  const ownsRun = () => !controller.signal.aborted && current()
  const worker = async () => {
    while (ownsRun() && next < models.length) {
      const model = models[next++]
      update(model.id, 'checking')
      try {
        await modelProvidersAPI.verifyInstance(
          model.provider_name,
          model.instance_id,
          model,
          controller.signal,
        )
        if (ownsRun()) update(model.id, 'success')
      } catch (error) {
        if (!ownsRun()) return
        if (error instanceof APIError && error.status === 401) {
          controller.abort()
          return
        }
        update(model.id, 'fail')
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, models.length) }, worker))
}

/** One mutation invalidates the catalog once after all the workers settle. */
export function useModelVerification(shown: TenantModel[]) {
  const enabled = shown.filter((model) => model.effective_status === 'active')
  const scope = JSON.stringify(
    enabled.map(({ provider_id, instance_id, id, name, model_types }) => [
      provider_id,
      instance_id,
      id,
      name,
      model_types,
    ]),
  )
  const run = useRef<AbortController | null>(null)
  const [statuses, setStatuses] = useState<Progress>({})
  const [stopped, setStopped] = useState(false)
  const mutation = useModelProviderMutation<void>()
  const [previousScope, setPreviousScope] = useState(scope)
  if (scope !== previousScope) {
    setPreviousScope(scope)
    setStatuses({})
    setStopped(false)
  }
  useLayoutEffect(() => {
    return () => {
      run.current?.abort()
      run.current = null
    }
  }, [scope])

  const failed = enabled.filter((model) => statuses[model.id] === 'fail')
  const passed = enabled.filter((model) => statuses[model.id] === 'success')
  const start = (retry: boolean) => {
    const targets = retry ? failed : enabled
    if (!targets.length || run.current || mutation.isPending) return
    const controller = new AbortController()
    run.current = controller
    setStopped(false)
    setStatuses((previous) => ({
      ...(retry && previous),
      ...Object.fromEntries(targets.map(({ id }) => [id, 'queued' as const])),
    }))
    mutation.mutate(async (isCurrent) => {
      const current = () => run.current === controller && isCurrent()
      try {
        await checkVisibleModels(targets, controller, current, (id, status) =>
          setStatuses((previous) => ({ ...previous, [id]: status })),
        )
      } finally {
        if (run.current === controller) {
          run.current = null
          if (!isCurrent()) setStatuses({})
          else if (controller.signal.aborted) {
            setStopped(true)
            setStatuses((previous) =>
              Object.fromEntries(
                Object.entries(previous).filter(
                  ([, status]) => status === 'success' || status === 'fail',
                ),
              ),
            )
          }
        }
      }
    })
  }
  return {
    start,
    stop: () => run.current?.abort(),
    clear: () => {
      setStatuses({})
      setStopped(false)
    },
    busy: mutation.isPending,
    failed: failed.length,
    passed: passed.length,
    total: enabled.length,
    statuses,
    stopped,
  }
}

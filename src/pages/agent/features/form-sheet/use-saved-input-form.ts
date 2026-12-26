import { useQueryClient } from '@tanstack/react-query'
import isEqual from 'lodash/isEqual'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useFetchInputForm } from '@/hooks/use-agent-request'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import { savedGraph } from '../../draft'
import { buildBeginInputListFromObject } from '../../hooks/use-get-begin-query'
import { useSaveDraft } from '../../hooks/use-save-draft'
import type { BeginQuery } from '../../types'

/**
 * The inputs a single node asks for. The server debugs the canvas it has
 * stored, so what is on screen is saved before the inputs are read, and again
 * before every run: the canvas stays editable beside the open panel.
 */
export function useSavedInputForm(
  open: boolean,
  canvasId?: string,
  componentId?: string,
) {
  const queryClient = useQueryClient()
  const save = useSaveDraft()
  /** The node the canvas was last saved for, and whether that worked. */
  const [prepared, setPrepared] = useState<{ node?: string; saved: boolean }>()
  const phase =
    !prepared || prepared.node !== componentId
      ? 'saving'
      : prepared.saved
        ? 'ready'
        : 'failed'
  const form = useFetchInputForm(
    canvasId,
    phase === 'ready' ? componentId : undefined,
  )
  /** Why the last run did not start. */
  const [held, setHeld] = useState<'unsaved' | 'changed'>()
  /** What was filled in, for inputs that changed under it. */
  const [filled, setFilled] = useState<BeginQuery[]>()
  const [checking, setChecking] = useState(false)
  /** The saved canvas the inputs on screen were read from. */
  const source = useRef(savedGraph.current)
  const turn = useRef(0)

  /** Starts over, whatever a save under way still brings. */
  const reset = useCallback(() => {
    turn.current += 1
    setPrepared(undefined)
    setHeld(undefined)
    setFilled(undefined)
  }, [])
  const prepare = async () => {
    const mine = turn.current
    const saved = await save()
    if (mine !== turn.current) return
    source.current = savedGraph.current
    queryClient.removeQueries({
      queryKey: agentQueryKeys.inputForm(canvasId ?? '', componentId ?? ''),
    })
    setPrepared({ node: componentId, saved })
  }
  const onOpen = useEffectEvent(() => void prepare())
  useEffect(() => {
    if (!open || !componentId) return
    onOpen()
    return reset
  }, [open, componentId, reset])

  /** True once the server has what is on screen and the node still asks for
   * the inputs that were filled in. Otherwise the panel says why not. */
  const readyToRun = async (values: BeginQuery[]) => {
    const mine = turn.current
    setHeld(undefined)
    setChecking(true)
    try {
      const saved = await save()
      // Closed in the meantime, or on to another node: nothing to run or say.
      if (mine !== turn.current) return false
      if (!saved) {
        setHeld('unsaved')
        return false
      }
      if (savedGraph.current === source.current) return true
      const { data, isError } = await form.refetch()
      // The panel shows that the inputs could not be read.
      if (isError || mine !== turn.current) return false
      source.current = savedGraph.current
      if (isEqual(data, form.data)) return true
      setFilled(values)
      setHeld('changed')
      return false
    } finally {
      setChecking(false)
    }
  }

  const parameters = useMemo(
    () =>
      buildBeginInputListFromObject(
        form.data as Record<string, BeginQuery>,
      ).map((item) => {
        const known = filled?.find(
          ({ key, type }) => key === item.key && type === item.type,
        )
        return known ? { ...item, value: known.value } : item
      }),
    [form.data, filled],
  )

  return {
    parameters,
    /** Whether the parameters carry values that were typed before. */
    prefilled: !!filled,
    loading: phase === 'saving' || form.isPlaceholderData,
    failed: phase === 'failed' ? 'save' : form.isError ? 'read' : undefined,
    retry: () => {
      if (phase !== 'failed') return void form.refetch()
      reset()
      void prepare()
    },
    checking,
    held,
    readyToRun,
  }
}

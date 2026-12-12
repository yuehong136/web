import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AgentShareSummary } from '@/types/agent'
import { isRetiredWorkflowInputType } from '../utils/workflow-input-types'
import type { AgentShareAccess } from './access'
import {
  buildInitialShareValues,
  isEmptyShareValue,
  isRequiredShareInput,
  type ShareFormValues,
} from './utils'
import type { useSharedAgentRunner } from './use-shared-agent-runner'

export function useShareStartup({
  access,
  inputs,
  inputCount,
  ready,
  isTaskMode,
  isWebhookMode = false,
  runner,
  startTaskMessage,
}: {
  access: AgentShareAccess
  inputs: AgentShareSummary['inputs'] | undefined
  inputCount: number
  ready: boolean
  isTaskMode: boolean
  isWebhookMode?: boolean
  runner: Pick<ReturnType<typeof useSharedAgentRunner>, 'isRunning' | 'submit'>
  startTaskMessage: string
}) {
  const { agentId, betaToken, userId, data } = access
  const hasRetiredInput = Object.values(inputs ?? {}).some((field) =>
    isRetiredWorkflowInputType(field.type),
  )
  const [formValues, setFormValues] = useState<ShareFormValues>(() =>
    buildInitialShareValues(inputs, data),
  )
  const [parameterDialogOpen, setParameterDialogOpen] = useState(false)
  const [beginReady, setBeginReady] = useState(inputCount === 0)
  const [pendingMessage, setPendingMessage] = useState<string | null>(null)
  const [promptedBeginInputs, setPromptedBeginInputs] = useState(false)
  const [startupRevision, setStartupRevision] = useState(0)
  const automaticTaskScope = useRef<object | null>(null)
  const [previousInputs, setPreviousInputs] = useState({ inputs, data })
  if (previousInputs.inputs !== inputs || previousInputs.data !== data) {
    setPreviousInputs({ inputs, data })
    setFormValues(buildInitialShareValues(inputs, data))
  }
  const startupScope = useMemo(
    () => ({
      agentId,
      betaToken,
      userId,
      inputCount,
      isTaskMode,
      isWebhookMode,
    }),
    [agentId, betaToken, userId, inputCount, isTaskMode, isWebhookMode],
  )
  const [previousScope, setPreviousScope] = useState(startupScope)
  if (previousScope !== startupScope) {
    setPreviousScope(startupScope)
    setBeginReady(inputCount === 0)
    setPromptedBeginInputs(false)
    setPendingMessage(null)
    setParameterDialogOpen(false)
  }
  if (
    ready &&
    !promptedBeginInputs &&
    !runner.isRunning &&
    inputCount > 0 &&
    !isWebhookMode
  ) {
    setParameterDialogOpen(true)
    setPromptedBeginInputs(true)
  }
  const markAutomaticTaskStarted = useCallback(() => {
    automaticTaskScope.current = startupScope
  }, [startupScope])
  const resetAutomaticTask = useCallback(() => {
    automaticTaskScope.current = null
    setPromptedBeginInputs(false)
    setStartupRevision((value) => value + 1)
  }, [])
  useEffect(() => {
    if (
      !ready ||
      runner.isRunning ||
      inputCount > 0 ||
      !isTaskMode ||
      isWebhookMode
    )
      return
    if (automaticTaskScope.current === startupScope) return
    automaticTaskScope.current = startupScope
    void runner.submit({
      query: '',
      values: formValues,
      files: [],
      userMessage: startTaskMessage,
    })
  }, [
    formValues,
    inputCount,
    isTaskMode,
    isWebhookMode,
    runner,
    ready,
    startupScope,
    startupRevision,
    startTaskMessage,
  ])
  return {
    formValues,
    setFormValues,
    parameterDialogOpen,
    setParameterDialogOpen: (open: boolean) => {
      // Dismissing a pending send leaves an editable draft. Reopening the
      // settings later must not send that old message on confirmation.
      if (!open) setPendingMessage(null)
      setParameterDialogOpen(open)
    },
    beginReady:
      ready &&
      beginReady &&
      !hasRetiredInput &&
      !Object.entries(inputs ?? {}).some(
        ([key, field]) =>
          isRequiredShareInput(field) && isEmptyShareValue(formValues[key]),
      ),
    setBeginReady,
    pendingMessage,
    setPendingMessage,
    markAutomaticTaskStarted,
    resetAutomaticTask,
  }
}

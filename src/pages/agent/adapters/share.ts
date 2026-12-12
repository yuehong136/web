import { AgentDialogueMode } from '../constant'
import type {
  AgentExternalInputs,
  AgentShareInputField,
  AgentShareSummary,
} from '@/types/agent'
import {
  coerceBeginInputOrder,
  getOrderedBeginInputEntries,
} from '../utils/begin-input-order'

export function adaptAgentShareInputs(
  inputs: AgentExternalInputs['inputs'] | undefined,
): Record<string, AgentShareInputField> {
  return Object.fromEntries(
    getOrderedBeginInputEntries(inputs).map(([key, value], index) => [
      key,
      {
        key,
        type: value?.type || 'string',
        value: value?.value,
        optional: value?.optional ?? value?.required === false,
        required: value?.required ?? !value?.optional,
        name: value?.name || key,
        label: value?.label || value?.name || key,
        order: coerceBeginInputOrder(value?.order) ?? index,
        options: value?.options || [],
      },
    ]),
  )
}

export function adaptAgentShareSummary(
  payload: AgentExternalInputs | undefined,
): AgentShareSummary {
  return {
    avatar: payload?.avatar,
    title: payload?.title ?? '',
    prologue: payload?.prologue,
    mode:
      payload?.mode === 'webhook'
        ? AgentDialogueMode.Webhook
        : payload?.mode || 'conversation',
    inputs: adaptAgentShareInputs(payload?.inputs),
  }
}

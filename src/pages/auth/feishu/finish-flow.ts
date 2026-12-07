/**
 * Finishes the flow Feishu redirected back with. The tab's record names the
 * flow secret, what the flow is for and where to land; without it the flow
 * cannot be finished here and the page answers as an expired request.
 */
import { webLoginAPI, type FeishuResult } from '@/api/web-login'
import { ROUTES } from '@/constants'
import { takeFlow, type FeishuIntent } from './flow-storage'

export interface FeishuCallbackParams {
  state: string | null
  code: string | null
  error: string | null
}

export interface FinishedFlow {
  intent: FeishuIntent
  returnTo: string
  result: FeishuResult
  /** The session JWT when the backend signed the user in. */
  session: string | null
}

export const readCallbackParams = (search: string): FeishuCallbackParams => {
  const params = new URLSearchParams(search)
  return {
    state: params.get('state'),
    code: params.get('code'),
    error: params.get('error'),
  }
}

const expired = (intent: FeishuIntent = 'login'): FinishedFlow => ({
  intent,
  returnTo: ROUTES.HOME,
  result: { outcome: 'expired' },
  session: null,
})

async function finish(params: FeishuCallbackParams): Promise<FinishedFlow> {
  if (!params.state) return expired()
  const flow = takeFlow(params.state)
  if (!flow) return expired()
  const callback = {
    state: params.state,
    flow_secret: flow.flowSecret,
    ...(params.code ? { code: params.code } : {}),
    ...(params.error ? { error: params.error } : {}),
  }
  try {
    if (flow.intent === 'link') {
      const result = await webLoginAPI.completeFeishuLink(callback)
      return { intent: 'link', returnTo: flow.returnTo, result, session: null }
    }
    const { result, session } = await webLoginAPI.completeFeishu(callback)
    return { intent: 'login', returnTo: flow.returnTo, result, session }
  } catch {
    // The record is spent either way; the page offers a fresh flow.
    return {
      intent: flow.intent,
      returnTo: flow.returnTo,
      result: { outcome: 'unavailable' },
      session: null,
    }
  }
}

const finishing = new Map<string, Promise<FinishedFlow>>()

/**
 * One completion per state, however often the page mounts (StrictMode runs
 * effects twice, and the record is gone after the first read).
 */
export function finishFlowOnce(
  params: FeishuCallbackParams,
): Promise<FinishedFlow> {
  const key = params.state ?? ''
  let pending = finishing.get(key)
  if (!pending) {
    pending = finish(params)
    finishing.set(key, pending)
  }
  return pending
}

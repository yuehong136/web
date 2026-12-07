import { webLoginAPI, type FeishuOutcome } from '@/api/web-login'
import { flowStateOf, saveFlow, type FeishuIntent } from './flow-storage'

export type FeishuStartResult =
  | { started: true }
  | { started: false; outcome: FeishuOutcome }

/**
 * Opens a Feishu flow and sends the tab to Feishu's authorize page; the
 * callback page finishes it. `returnTo` is where to land afterwards. A
 * request failure throws; an answer that rules the flow out is returned.
 */
export async function startFeishuFlow(
  intent: FeishuIntent,
  returnTo: string,
  navigate: (url: string) => void = (url) => window.location.assign(url),
): Promise<FeishuStartResult> {
  const answer =
    intent === 'link'
      ? await webLoginAPI.startFeishuLink()
      : await webLoginAPI.startFeishu()
  if (answer.kind === 'blocked')
    return { started: false, outcome: answer.outcome }
  const { flow } = answer
  const state = flowStateOf(flow.authorize_url)
  // Without the record the callback could not prove this tab started the
  // flow, so do not send the user to Feishu for nothing.
  if (
    !state ||
    !saveFlow(
      state,
      { flowSecret: flow.flow_secret, intent, returnTo },
      flow.expires_in,
    )
  )
    return { started: false, outcome: 'unavailable' }
  navigate(flow.authorize_url)
  return { started: true }
}

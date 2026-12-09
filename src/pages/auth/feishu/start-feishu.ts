import { webLoginAPI, type FeishuOutcome } from '@/api/web-login'
import { ROUTES } from '@/constants'
import { flowStateOf, saveFlow, type FeishuIntent } from './flow-storage'

export type FeishuStartResult =
  | { started: true }
  | { started: false; outcome: FeishuOutcome }

export interface FeishuStartOptions {
  /**
   * Inside the Feishu client: no authorize page, the callback page asks the
   * client for the code (`tt.requestAccess`).
   */
  inClient?: boolean
  /** Leaves for Feishu's authorize page; a full navigation. */
  leave?: (url: string) => void
  /**
   * Loads the callback page for an in-client flow; a full page load that
   * replaces the current entry. Feishu allows requestAccess only on a page
   * listed among the app's redirect URLs, and an in-app route change would
   * leave the page loaded at the sign-in address.
   */
  open?: (path: string) => void
}

const assign = (url: string) => window.location.assign(url)
const replace = (url: string) => window.location.replace(url)

/**
 * Opens a Feishu flow. Normally the tab goes to Feishu's authorize page and
 * the callback page finishes the flow when Feishu sends it back. In-client
 * the tab loads the callback page straight away, which Feishu lists among
 * the app's redirect URLs, the only pages where requestAccess works.
 *
 * `returnTo` is where to land afterwards. A request failure throws; an
 * answer that rules the flow out is returned.
 */
export async function startFeishuFlow(
  intent: FeishuIntent,
  returnTo: string,
  { inClient = false, leave = assign, open = replace }: FeishuStartOptions = {},
): Promise<FeishuStartResult> {
  const request = { inClient }
  const answer =
    intent === 'link'
      ? await webLoginAPI.startFeishuLink(request)
      : await webLoginAPI.startFeishu(request)
  if (answer.kind === 'blocked')
    return { started: false, outcome: answer.outcome }
  // Without the record the callback could not prove this tab started the
  // flow, so do not send the user on for nothing.
  if (answer.kind === 'in-client') {
    const { flow } = answer
    const saved = saveFlow(
      flow.state,
      {
        flowSecret: flow.flow_secret,
        intent,
        returnTo,
        inClient: true,
        appId: flow.app_id,
      },
      flow.expires_in,
    )
    if (!saved) return { started: false, outcome: 'unavailable' }
    open(ROUTES.FEISHU_CALLBACK)
    return { started: true }
  }
  const { flow } = answer
  const state = flowStateOf(flow.authorize_url)
  if (
    !state ||
    !saveFlow(
      state,
      { flowSecret: flow.flow_secret, intent, returnTo },
      flow.expires_in,
    )
  )
    return { started: false, outcome: 'unavailable' }
  leave(flow.authorize_url)
  return { started: true }
}

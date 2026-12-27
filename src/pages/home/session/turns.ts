/**
 * 一次发送从接纳到结束的归属与收口。
 *
 * 请求归属：每次发送持有自己的请求对象，只有仍是当前所有者时才能写正文、报错或
 * 复位流式状态。停止、切换会话/应用/身份都会收回归属；收回只终止本地订阅，
 * 不代表服务端任务已取消。离开首页不收回，回答继续写进会话。
 *
 * 终态：只有流里的完成帧算完成。其余结束方式（停止接收、无完成帧、断网、超时、
 * 401/429/5xx、业务错误帧）作为消息状态显示，正文、引用与执行步骤保留，
 * 只用固定文案提示，不展示后端错误原文，也不自动重发。
 */
import { answerStatusTone } from '@/lib/chat/answer-status'
import { toast } from '@/lib/toast'
import i18n from '@/locales/i18n'
import type { AnswerStatusKind } from '../types'
import {
  answerStatusMessageKey,
  resolveAnswerKind,
  settleAnswerMessage,
} from '../utils/answer-status'
import {
  currentHomeSession,
  detachRequest,
  isHomeOpen,
  showHomeActivity,
  type HomeRequest,
  type HomeSession,
} from './home-session'

/** 接纳闸门保证同一时间只有一次发送；新请求接管前先收回残留的旧归属 */
export function claimRequest(
  session: HomeSession,
  options: Pick<HomeRequest, 'restore' | 'question' | 'endsWithPage'> = {},
): HomeRequest {
  detachRequest(session)
  const request: HomeRequest = {
    ...options,
    controller: new AbortController(),
    assistantMessageId: null,
    verdict: null,
  }
  session.request = request
  return request
}

/** 只有仍持有归属的请求才复位，不能清掉新请求的状态 */
export function releaseRequest(session: HomeSession, request: HomeRequest) {
  if (session.request !== request) return
  session.request = null
  session.state.setState({ isStreaming: false })
}

/**
 * 结束一次回答：消息上写入结束原因并保留已收到的内容；除停止外都用固定文案提示。
 * 没有完成的重新生成则换回原来的回答。返回回答是否正常完成。
 */
export function settleAnswer(
  session: HomeSession,
  request: HomeRequest,
  kind: AnswerStatusKind | null,
): boolean {
  const { assistantMessageId, restore } = request
  if (kind && restore) session.transcript.setMessages(restore)
  else if (assistantMessageId)
    session.transcript.setMessages((prev) =>
      prev.map((message) =>
        message.id === assistantMessageId
          ? settleAnswerMessage(message, kind)
          : message,
      ),
    )
  if (!kind) return true
  if (!isHomeOpen()) return false
  const restored = restore && i18n.t('home.answerStatus.restored')
  // 提示级别按共享终态合同：停止不弹提示，结果未确认为警告，其余为错误
  const tone = answerStatusTone(kind)
  if (tone === 'neutral') {
    if (restored) toast.info(restored)
    return false
  }
  const message = i18n.t(
    // 还没有消息可挂（创建会话失败）时，笼统的失败按创建失败提示
    !assistantMessageId && kind === 'failed'
      ? 'home.history.createFailed'
      : answerStatusMessageKey(kind),
  )
  const notify = tone === 'warning' ? toast.warning : toast.error
  if (restored) notify(message, { description: restored })
  else notify(message)
  return false
}

/** 停止：只终止本地接收并保留已收到的内容，不代表服务端已取消 */
export function stopAnswer(session: HomeSession) {
  const { request } = session
  if (request)
    settleAnswer(
      session,
      request,
      resolveAnswerKind(request.verdict, 'stopped'),
    )
  detachRequest(session)
}

/**
 * Single-flight gate for everything that writes to the conversation. It is
 * claimed synchronously, so a second submit in the same tick is refused; the
 * returned promise settles once the gate has reopened.
 */
export function runExclusive(
  session: HomeSession,
  task: () => Promise<void>,
): Promise<void> | false {
  if (session.state.getState().isSendPending) return false
  session.state.setState({ isSendPending: true })
  return task().finally(() => session.state.setState({ isSendPending: false }))
}

/** Runs one question and its answer; `turn` resolves true once it completed. */
export function runTurn(
  session: HomeSession,
  turn: () => Promise<boolean>,
): Promise<void> | false {
  let completed = false
  const running = runExclusive(session, async () => {
    completed = await turn()
  })
  if (running === false) return false
  showHomeActivity('running')
  return running.then(() => {
    // The identity it belonged to is gone, and so is its place in the frame.
    if (session !== currentHomeSession()) return
    if (session.queue.advance(completed)) return
    showHomeActivity(isHomeOpen() ? null : completed ? 'ready' : 'interrupted')
  })
}

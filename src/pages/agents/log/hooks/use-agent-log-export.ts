import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { agentAPI } from '@/api/agent'
import { downloadCsvFile } from '@/lib/download'
import { resolveLocalizedText } from '@/lib/agent'
import { parseServerDate } from '@/lib/server-date'
import { toast } from '@/lib/toast'
import {
  adaptAgentSession,
  adaptAgentSessionList,
  buildSessionErrorSummary,
  extractLatestSessionOutput,
  extractSessionTitle,
} from '@/pages/agent/adapters'
import { extractThinkContent } from '@/utils/think-utils'
import type { AgentFlow, AgentSession } from '@/types/agent'
import { AGENT_LOG_CSV_COLUMNS, AGENT_LOG_STATUS_LABELS } from '../constants'
import { AgentLogStatus, type AgentLogParams } from '../types'
import {
  buildAgentSessionServerParams,
  extractAgentLogStatus,
  filterAgentLogSessions,
} from './use-agent-log-list'

type RoleLabels = Record<'user' | 'assistant', string>

interface BuildCsvOptions {
  roleLabels?: RoleLabels
  canvasId: string
  agent?: AgentFlow
  sessions: AgentSession[]
}

interface ExportOptions {
  canvasId: string
  agent?: AgentFlow
  params: AgentLogParams
}

function resolveUnknownText(value: unknown): string {
  if (typeof value === 'string') {
    return value
  }
  if (value && typeof value === 'object') {
    return resolveLocalizedText(
      value as Parameters<typeof resolveLocalizedText>[0],
      '',
    )
  }
  return ''
}

function normalizeCell(value: unknown): string {
  if (value === undefined || value === null) {
    return ''
  }
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  return JSON.stringify(value)
}

export function escapeCsvCell(value: unknown): string {
  const normalized = normalizeCell(value)
  if (!/[",\n\r]/.test(normalized)) {
    return normalized
  }
  return `"${normalized.replace(/"/g, '""')}"`
}

/** The time the list shows, with its zone. The server's date has none. */
function toCsvTime(session: AgentSession, key: 'create' | 'update'): string {
  const time = session[`${key}_time`] || parseServerDate(session[`${key}_date`])
  return time > 0 ? new Date(time).toISOString() : ''
}

// Export only the text a participant sees. Structured blocks also carry
// tool arguments, attachment URLs and other private execution metadata.
function messageText(value: unknown): string {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  )
    return String(value)
  if (Array.isArray(value))
    return value.map(messageText).filter(Boolean).join('\n')
  if (!value || typeof value !== 'object') return ''
  const block = value as Record<string, unknown>
  if (
    block.type &&
    !['text', 'input_text', 'output_text'].includes(String(block.type))
  )
    return ''
  return messageText(
    block.text ?? block.content ?? block._answer ?? block.answer,
  )
}

function answerText(value: unknown): string {
  const text = messageText(value)
  return text.includes('<') ? extractThinkContent(text).mainContent : text
}

function conversationDetail(session: AgentSession, labels: RoleLabels): string {
  const lines: string[] = []
  for (const { role, content } of session.messages ?? []) {
    if (role !== 'assistant' && role !== 'user') continue
    const text =
      role === 'assistant' ? answerText(content) : messageText(content)
    lines.push(labels[role] + ': ' + text)
  }
  return lines.join('\n')
}

export function extractLatestSessionQuery(session: AgentSession): string {
  const firstUserMessage = (session.messages || []).find(
    (message) => message.role === 'user',
  )
  return firstUserMessage
    ? messageText(firstUserMessage.content)
    : extractSessionTitle(session, '')
}

export function summarizeLatestSessionOutput(session: AgentSession): string {
  const output =
    extractLatestSessionOutput(session)?.value ?? session.latestOutput
  const text = answerText(output)
  return text.length > 200 ? `${text.slice(0, 200)}...` : text
}

export function buildAgentLogCsv({
  canvasId,
  agent,
  sessions,
  roleLabels = { user: 'User', assistant: 'Assistant' },
}: BuildCsvOptions): string {
  const agentTitle = resolveLocalizedText(agent?.title, '')
  const rows = sessions.map((rowData) => {
    const session = rowData.messages ? rowData : adaptAgentSession(rowData)
    const status = extractAgentLogStatus(session)
    const row = {
      id: session.id,
      canvas_id: session.canvas_id || canvasId,
      agent_title: agentTitle,
      user_id: session.user_id || session.exp_user_id || '',
      source: session.source || '',
      status:
        AGENT_LOG_STATUS_LABELS[status] ||
        AGENT_LOG_STATUS_LABELS[AgentLogStatus.WARN],
      round: session.round ?? '',
      duration: session.duration ?? '',
      tokens: session.tokens ?? '',
      message_count: session.message_count ?? session.messages?.length ?? '',
      error_summary: buildSessionErrorSummary(session) || '',
      latest_query: extractLatestSessionQuery(session),
      latest_output_summary: summarizeLatestSessionOutput(session),
      create_time: toCsvTime(session, 'create'),
      update_time: toCsvTime(session, 'update'),
      version_title: resolveUnknownText(session.version_title),
      conversation_detail: conversationDetail(session, roleLabels),
    }

    return AGENT_LOG_CSV_COLUMNS.map((column) =>
      escapeCsvCell(row[column]),
    ).join(',')
  })

  return [AGENT_LOG_CSV_COLUMNS.join(','), ...rows].join('\n')
}

export function buildAgentLogCsvFilename(
  canvasId: string,
  date = new Date(),
): string {
  const day = date.toISOString().slice(0, 10)
  return `agent-sessions-${canvasId}-${day}.csv`
}

export function useAgentLogExport() {
  const { t } = useTranslation()
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = async ({ canvasId, agent, params }: ExportOptions) => {
    setIsExporting(true)
    try {
      const response = await agentAPI.fetchSessions(
        canvasId,
        // exp_user_id selects the Explorer name-only view. Apply this filter
        // to the full, access-controlled log rows instead.
        buildAgentSessionServerParams({ ...params, user: undefined }),
        { allPages: true },
      )
      const rows = (
        Array.isArray(response) ? response : response.sessions
      ).filter((row) => !params.user || row.exp_user_id === params.user)
      if (
        rows.some(
          (row) => !Array.isArray(row.messages) && !Array.isArray(row.message),
        )
      ) {
        throw new Error('Missing session messages')
      }
      const sessions = filterAgentLogSessions(
        adaptAgentSessionList(rows).sessions,
        params,
      )
      if (!sessions.length) {
        toast.warning(t('agents.runLogs.emptyDescription'))
        return
      }
      downloadCsvFile(
        buildAgentLogCsv({
          canvasId,
          agent,
          sessions,
          roleLabels: {
            user: t('agents.runLogs.user'),
            assistant: t('agents.runLogs.assistant'),
          },
        }),
        buildAgentLogCsvFilename(canvasId),
      )
      toast.success(t('agents.runLogs.exported'))
    } catch {
      toast.error(t('agents.runLogs.exportFailed'))
    } finally {
      setIsExporting(false)
    }
  }

  return {
    isExporting,
    handleExport,
  }
}

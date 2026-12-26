import type { TFunction } from 'i18next'
import { fetchSharedAgentAttachment } from '@/api/agent-attachment'
import type { RuntimeAttachment } from '../features/runtime-workbench/types'

const getAttachmentDocId = (file: RuntimeAttachment) => {
  const docId = file.doc_id || file.docId || file.id
  return typeof docId === 'string' ? docId : ''
}

const getAttachmentExt = (file: RuntimeAttachment) => {
  const ext = file.format || file.type || file.name.split('.').pop()
  return typeof ext === 'string' && ext ? ext.replace(/^\./, '') : 'markdown'
}

const getDownloadFilename = (response: Response, fallback: string) => {
  const disposition = response.headers.get('Content-Disposition')
  const utf8Match = disposition?.match(/filename\*=UTF-8''([^;\s]+)/)
  const asciiMatch =
    disposition?.match(/filename="([^"]+)"/) ||
    disposition?.match(/filename=([^;\s]+)/)

  return decodeURIComponent(
    utf8Match?.[1] || asciiMatch?.[1] || fallback || 'download',
  )
}

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export async function downloadShareAttachment({
  file,
  agentId,
  sessionId,
  betaToken,
  t,
}: {
  file: RuntimeAttachment
  agentId: string
  sessionId: string | null
  betaToken: string
  /** The page's translator: share pages and widgets scope their own locale. */
  t: TFunction
}) {
  const docId = getAttachmentDocId(file)

  if (!agentId) {
    throw new Error(t('agent.share.attachmentMissingAgentId'))
  }

  if (!docId) {
    throw new Error(t('agent.share.attachmentMissingDocId'))
  }

  if (!sessionId || !betaToken) {
    throw new Error(t('agent.share.attachmentDownloadFailed'))
  }

  const response = await fetchSharedAgentAttachment({
    agentId,
    sessionId,
    betaToken,
    docId,
    filename: file.name,
    extension: getAttachmentExt(file),
  })

  if (response.status !== 200) {
    throw new Error(
      `${t('agent.share.attachmentDownloadFailed')} (HTTP ${response.status})`,
    )
  }

  const blob = await response.blob()
  downloadBlob(blob, getDownloadFilename(response, file.name))
}

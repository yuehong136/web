export type PreviewErrorCategory =
  'not-found' | 'forbidden' | 'session-expired' | 'unsupported' | 'unavailable'

/** 文件端点用 HTTP 状态区分失败，界面只展示对应的本地文案。 */
export const categorizePreviewFailure = (
  status?: number,
): PreviewErrorCategory => {
  if (status === 401) return 'session-expired'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not-found'
  return 'unavailable'
}

const PREVIEW_ERROR_MESSAGE_KEYS = {
  'not-found': 'previewErrors.view.notFound',
  forbidden: 'previewErrors.view.forbidden',
  'session-expired': 'previewErrors.view.sessionExpired',
  unsupported: 'previewErrors.view.unsupported',
  unavailable: 'previewErrors.view.unavailable',
} as const satisfies Record<PreviewErrorCategory, string>

/** 下载不检查空文件；读不到分类原因的失败统一提示下载失败 */
const DOWNLOAD_ERROR_MESSAGE_KEYS = {
  'not-found': 'previewErrors.download.notFound',
  forbidden: 'previewErrors.download.forbidden',
  'session-expired': 'previewErrors.download.sessionExpired',
  unsupported: 'previewErrors.download.failed',
  unavailable: 'previewErrors.download.failed',
} as const satisfies Record<PreviewErrorCategory, string>

export const previewErrorMessageKey = (category: PreviewErrorCategory) =>
  PREVIEW_ERROR_MESSAGE_KEYS[category]

export const documentDownloadErrorMessageKey = (
  category: PreviewErrorCategory,
) => DOWNLOAD_ERROR_MESSAGE_KEYS[category]

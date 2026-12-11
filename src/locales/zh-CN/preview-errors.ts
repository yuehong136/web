/**
 * Why a document could not be previewed or downloaded. Answers cite documents
 * on Home, Explore, Search and the agent pages, so these few strings load
 * apart from the knowledge domain, which those pages would otherwise fetch whole.
 */
export const resource = {
  previewErrors: {
    view: {
      notFound: '文档不存在或已被删除。',
      forbidden: '没有查看此文档的权限。',
      sessionExpired: '登录已过期，请重新登录后再查看。',
      unsupported: '文件为空或格式不受支持，无法预览。',
      unavailable: '暂时无法加载预览。请检查网络连接，或稍后重试。',
      unreadable: '无法解析此文件，文件可能已损坏或格式不受支持。',
    },
    download: {
      notFound: '文档不存在或已被删除，无法下载。',
      forbidden: '没有下载此文档的权限，请联系管理员。',
      sessionExpired: '登录已过期，请重新登录后再下载。',
      failed: '下载失败。请检查网络连接，或稍后重试。',
    },
  },
}

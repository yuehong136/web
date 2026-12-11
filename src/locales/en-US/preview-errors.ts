/**
 * Why a document could not be previewed or downloaded. Answers cite documents
 * on Home, Explore, Search and the agent pages, so these few strings load
 * apart from the knowledge domain, which those pages would otherwise fetch whole.
 */
export const resource = {
  previewErrors: {
    view: {
      notFound: 'This document does not exist or has been deleted.',
      forbidden: 'You do not have permission to view this document.',
      sessionExpired:
        'Your session has expired. Sign in again to view this document.',
      unsupported:
        'This file is empty or in a format that cannot be previewed.',
      unavailable:
        'The preview could not be loaded. Check your connection or try again later.',
      unreadable:
        'This file could not be read. It may be damaged or in an unsupported format.',
    },
    download: {
      notFound:
        'This document does not exist or has been deleted, so it cannot be downloaded.',
      forbidden:
        'You do not have permission to download this document. Contact an administrator.',
      sessionExpired:
        'Your session has expired. Sign in again to download this document.',
      failed: 'The download failed. Check your connection or try again later.',
    },
  },
}

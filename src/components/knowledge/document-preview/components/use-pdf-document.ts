import { useEffect, useState } from 'react'
// The copy that react-pdf-highlighter depends on; its viewer draws from it.
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
} from 'pdfjs-dist'
import { pdfWorkerSrc } from '../constants'

type LoadedPdf =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; document: PDFDocumentProxy }

/**
 * A PDF and the worker that reads it, for as long as the caller is mounted.
 *
 * The loader of react-pdf-highlighter keeps the worker of a document that is
 * dropped while it loads, and shows a slow document over the one that replaced
 * it. A reader who pages through citations would do both all the time.
 */
export function usePdfDocument(url: string): LoadedPdf {
  const [loaded, setLoaded] = useState<{ url: string; result: LoadedPdf }>()

  useEffect(() => {
    let active = true
    GlobalWorkerOptions.workerSrc = pdfWorkerSrc
    const task = getDocument({
      url,
      cMapUrl: '/pdfjs-dist/cmaps/',
      cMapPacked: true,
    })
    task.promise.then(
      (document) => {
        if (active) setLoaded({ url, result: { kind: 'ready', document } })
      },
      (error: unknown) => {
        if (!active) return
        console.error('[PDF] document failed to load:', error)
        setLoaded({ url, result: { kind: 'failed' } })
      },
    )
    return () => {
      active = false
      // Also ends the worker, whether or not the document ever loaded.
      void task.destroy().catch(() => undefined)
    }
  }, [url])

  return loaded?.url === url ? loaded.result : { kind: 'loading' }
}

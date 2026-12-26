import { memo, useEffect, useRef, useState, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { prepareExcelPreview } from './excel-preview-workbook'
import { guardFocus } from './excel-focus'
import { PassageNotice } from './passage-controls'
import { ErrorState, LoadingState } from './preview-state'
import '@/components/knowledge/document-preview/components/excel-preview.css'

const ExcelPreviewInner: FC<{
  arrayBuffer?: ArrayBuffer
  sourceUrl: string
  /** A passage was asked for. */
  hasLocation?: boolean
}> = ({ arrayBuffer, sourceUrl, hasLocation = false }) => {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const previewerRef = useRef<ReturnType<
    typeof import('@js-preview/excel').default.init
  > | null>(null)

  useEffect(() => {
    let mounted = true
    let releaseFocus: (() => void) | undefined

    const loadExcel = async () => {
      if (!containerRef.current) return

      try {
        setLoading(true)
        setFailed(false)

        if (!arrayBuffer) {
          throw new Error(t('knowledge.preview.excelPreviewFailed'))
        }

        const [jsPreviewExcel, , workbook] = await Promise.all([
          import('@js-preview/excel'),
          import('@js-preview/excel/lib/index.css'),
          prepareExcelPreview(
            arrayBuffer,
            `[${t('knowledge.preview.fileTypes.image')}]`,
          ),
        ])
        if (!mounted || !containerRef.current) return

        if (previewerRef.current) {
          previewerRef.current.destroy()
        }

        const excelPreviewer = jsPreviewExcel.default.init(containerRef.current)
        previewerRef.current = excelPreviewer

        releaseFocus = guardFocus(containerRef.current, excelPreviewer)

        await excelPreviewer.preview(workbook)

        if (mounted) {
          setLoading(false)
        }
      } catch (err) {
        if (mounted) {
          console.error('Excel preview error:', err)
          // 解析库的报错只进控制台，界面显示固定文案
          setFailed(true)
          setLoading(false)
        }
      }
    }

    loadExcel()

    return () => {
      mounted = false
      releaseFocus?.()
      if (previewerRef.current) {
        previewerRef.current.destroy()
        previewerRef.current = null
      }
    }
  }, [arrayBuffer, t])

  // The sheet measures itself again only when the window does; a notice above
  // it or a wider panel changes its room too.
  useEffect(() => {
    if (loading || !containerRef.current) return
    const observer = new ResizeObserver(() =>
      window.dispatchEvent(new Event('resize')),
    )
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [loading])

  if (failed) {
    return (
      <ErrorState
        fileKind="xlsx"
        title={t('knowledge.preview.excelPreviewFailed')}
        message={t('previewErrors.view.unreadable')}
        url={sourceUrl}
      />
    )
  }

  return (
    <div className="flex h-full w-full flex-col">
      {/* The sheet is drawn on a canvas; there is no row to mark in it. */}
      {hasLocation && !loading && <PassageNotice reason="format" />}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-surface">
        {loading && (
          <div className="absolute inset-0 z-10">
            <LoadingState message={t('knowledge.preview.loadingExcel')} />
          </div>
        )}
        <div
          ref={containerRef}
          className="excel-csv-previewer h-full w-full rounded-radius-md border border-line p-space-base"
        />
      </div>
    </div>
  )
}

export const ExcelPreview = memo(ExcelPreviewInner)

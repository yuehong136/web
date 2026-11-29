import { memo, useEffect, useRef, useState, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { prepareExcelPreview } from './excel-preview-workbook'
import { ErrorState, LoadingState } from './preview-state'
import '@/components/knowledge/document-preview/components/excel-preview.css'

const ExcelPreviewInner: FC<{
  arrayBuffer?: ArrayBuffer
  sourceUrl: string
}> = ({ arrayBuffer, sourceUrl }) => {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const previewerRef = useRef<ReturnType<
    typeof import('@js-preview/excel').default.init
  > | null>(null)

  useEffect(() => {
    let mounted = true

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
      if (previewerRef.current) {
        previewerRef.current.destroy()
        previewerRef.current = null
      }
    }
  }, [arrayBuffer, t])

  if (failed) {
    return (
      <ErrorState
        fileKind="xlsx"
        title={t('knowledge.preview.excelPreviewFailed')}
        message={t('knowledge.preview.errors.unreadable')}
        url={sourceUrl}
      />
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-surface">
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
  )
}

export const ExcelPreview = memo(ExcelPreviewInner)

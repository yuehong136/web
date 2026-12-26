import { memo, useEffect, useRef, useState, type FC } from 'react'
import { Presentation, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import type { SourceLocation } from '@/lib/knowledge/source-location'
import { cn } from '@/lib/utils'
import type { OnLocate } from '../types'
import { PassageControls, PassageNotice } from './passage-controls'
import { areaOf, scrollTarget, scrollToPlace } from './passage-places'
import { ErrorState, LoadingState } from './preview-state'
import { useRenderedPassage } from './use-passage'
import '@/components/knowledge/document-preview/components/ppt-preview.css'

const SLIDE = '.pptx-preview-slide-wrapper'

const PptPreviewInner: FC<{
  arrayBuffer?: ArrayBuffer
  sourceUrl: string
  location?: SourceLocation
  onLocate?: OnLocate
}> = ({ arrayBuffer, sourceUrl, location, onLocate }) => {
  const { t } = useTranslation()
  const measureRef = useRef<HTMLDivElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [slideCount, setSlideCount] = useState(0)
  const [zoom, setZoom] = useState(100)
  const scrollerRef = useRef<HTMLDivElement>(null)

  // A slide is the smallest place the parser reports for a presentation.
  const passage = useRenderedPassage({
    location,
    onLocate,
    frame: scrollerRef,
    rendered: loading ? null : arrayBuffer,
    find: ({ slide }) => {
      const target =
        slide && wrapperRef.current?.querySelectorAll(SLIDE)[slide - 1]
      return target ? [[target]] : []
    },
    reveal: (places, animate) => {
      const area = areaOf(places)
      if (scrollerRef.current && area)
        scrollToPlace(
          scrollerRef.current,
          scrollTarget(scrollerRef.current, area),
          animate,
        )
    },
  })

  useEffect(() => {
    let mounted = true

    const loadPpt = async () => {
      if (!measureRef.current || !wrapperRef.current) return

      try {
        setLoading(true)
        setFailed(false)
        setSlideCount(0)
        wrapperRef.current.innerHTML = ''

        const pptxPreview = await import('pptx-preview')

        if (!arrayBuffer) {
          throw new Error(t('knowledge.preview.pptPreviewFailed'))
        }
        if (!mounted || !measureRef.current || !wrapperRef.current) return

        const slideWidth = Math.max(measureRef.current.clientWidth - 64, 280)
        const slideHeight = Math.round((slideWidth * 9) / 16)

        const pptPreviewer = pptxPreview.init(wrapperRef.current, {
          width: slideWidth,
          height: slideHeight,
        })
        await pptPreviewer.preview(arrayBuffer)

        if (mounted) {
          const slides = wrapperRef.current?.querySelectorAll(SLIDE)
          setSlideCount(slides?.length ?? 0)
          setLoading(false)
        }
      } catch (err) {
        if (mounted) {
          console.error('PPT preview error:', err)
          // 解析库的报错只进控制台，界面显示固定文案
          setFailed(true)
          setLoading(false)
        }
      }
    }

    loadPpt()
    return () => {
      mounted = false
    }
  }, [arrayBuffer, t])

  if (failed) {
    return (
      <ErrorState
        fileKind="pptx"
        title={t('knowledge.preview.pptPreviewFailed')}
        message={t('previewErrors.view.unreadable')}
        url={sourceUrl}
      />
    )
  }

  return (
    <div className="ppt-previewer flex h-full w-full flex-col" ref={measureRef}>
      <div className="flex shrink-0 items-center justify-between border-b border-line-subtle bg-surface px-space-md py-space-xs">
        <div className="flex items-center gap-space-xs text-fg-muted">
          <Presentation className="size-icon-sm shrink-0" aria-hidden="true" />
          {!loading && slideCount > 0 && (
            <span className="text-sm">
              {t('knowledge.preview.slideCount', { count: slideCount })}
            </span>
          )}
          {loading && (
            <span className="text-sm">{t('knowledge.preview.loading')}</span>
          )}
        </div>
        <PassageControls
          index={passage.index}
          count={passage.count}
          onGo={passage.go}
        />
        <div className="flex items-center gap-space-xs">
          <Button
            variant="ghost"
            onClick={() => setZoom((z) => Math.max(50, z - 10))}
            disabled={zoom <= 50 || loading}
            size="icon-sm"
            aria-label={t('knowledge.preview.zoomOut')}
          >
            <ZoomOut className="size-icon-sm" aria-hidden="true" />
          </Button>
          <span className="min-w-12 text-center text-sm text-fg-muted tabular-nums">
            {zoom}%
          </span>
          <Button
            variant="ghost"
            onClick={() => setZoom((z) => Math.min(200, z + 10))}
            disabled={zoom >= 200 || loading}
            size="icon-sm"
            aria-label={t('knowledge.preview.zoomIn')}
          >
            <ZoomIn className="size-icon-sm" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            onClick={() => setZoom(100)}
            disabled={zoom === 100 || loading}
            size="icon-sm"
            aria-label={t('knowledge.preview.reset')}
          >
            <RotateCcw className="size-icon-sm" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {passage.count === 0 && <PassageNotice reason="missing" />}
      <div
        ref={scrollerRef}
        className="ppt-scroll-area relative flex-1 overflow-auto"
      >
        {loading && (
          <div className="absolute inset-0 z-10">
            <LoadingState message={t('knowledge.preview.loadingPpt')} />
          </div>
        )}
        <div
          className={cn('py-space-lg', loading && 'invisible')}
          style={{
            zoom: `${zoom}%`,
            minWidth: zoom < 100 ? `${10000 / zoom}%` : undefined,
          }}
        >
          <div ref={wrapperRef} />
        </div>
      </div>
    </div>
  )
}

export const PptPreview = memo(PptPreviewInner)

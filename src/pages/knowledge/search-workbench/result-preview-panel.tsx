import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { HighlightText } from '@/components/knowledge/HighlightText'
import type { InspectorPanelProps } from '@/components/patterns'

import type { RetrievalResultView } from './types'
import { ResultSourceLink } from './result-source-link'
import { formatResultScore, hasUnavailableScore } from './utils'

interface ResultPreviewProps {
  result: RetrievalResultView
  highlightEnabled: boolean
  isMarkdownPreview: boolean
  onTogglePreview: () => void
}

/** Read the passage before inspecting its retrieval scores. */
export const ResultPreview: React.FC<ResultPreviewProps> = ({
  result,
  highlightEnabled,
  isMarkdownPreview,
  onTogglePreview,
}) => {
  const { t } = useTranslation()
  const scores = [
    { key: 'combined', label: t('knowledge.search.similarity') },
    { key: 'vector', label: t('knowledge.search.vector') },
    { key: 'term', label: t('knowledge.search.text') },
  ] as const

  return (
    <div className="flex flex-col gap-space-md text-sm">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <SegmentedControl
          aria-label={t('knowledge.search.previewMode')}
          size="sm"
          value={isMarkdownPreview ? 'raw' : 'preview'}
          onValueChange={(value) => {
            if ((value === 'raw') !== isMarkdownPreview) onTogglePreview()
          }}
          options={[
            { value: 'preview', label: t('knowledge.search.preview') },
            { value: 'raw', label: t('knowledge.search.raw') },
          ]}
        />
        <span className="text-xs text-fg-subtle tabular-nums">
          {t('knowledge.search.charsCount', { count: result.text.length })}
        </span>
      </div>

      {isMarkdownPreview ? (
        <pre className="rounded-radius-md bg-sunken p-space-sm text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-fg-muted">
          {result.text}
        </pre>
      ) : (
        <div className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-fg-muted">
          <HighlightText
            html={result.highlight}
            text={result.text}
            enableHighlight={highlightEnabled}
          />
        </div>
      )}
      <section className="space-y-space-sm border-t border-line-subtle pt-space-md">
        <h3 className="font-medium text-fg">
          {t('knowledge.search.scoresLabel')}
        </h3>
        <ul
          aria-label={t('knowledge.search.scoresLabel')}
          className="flex flex-col gap-space-xs text-fg-muted"
        >
          {scores.map((score) => (
            <li key={score.key} className="tabular-nums">
              {score.label}: {formatResultScore(result.scores[score.key], t)}
            </li>
          ))}
          <li className="font-mono text-xs wrap-anywhere text-fg-subtle">
            {t('knowledge.search.resultId', { id: result.id })}
          </li>
        </ul>

        {hasUnavailableScore(result) && (
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('knowledge.search.scoreUnavailableNote')}
          </p>
        )}
      </section>
    </div>
  )
}

interface ResultPreviewPanelOptions extends Omit<ResultPreviewProps, 'result'> {
  kbId?: string
  result: RetrievalResultView | null
  onClose: () => void
}

/**
 * Inspector props for the previewed result, replacing the preview dialog so
 * the result list stays visible beside it.
 */
export function useResultPreviewPanel({
  kbId,
  result,
  onClose,
  ...props
}: ResultPreviewPanelOptions): InspectorPanelProps {
  const { t } = useTranslation()
  return {
    open: Boolean(result),
    onOpenChange: (open) => {
      if (!open) onClose()
    },
    scopeKey: 'knowledge-search-result',
    title: result?.doc.name || t('knowledge.search.previewTitle'),
    description:
      result?.doc.page !== undefined
        ? [
            t('knowledge.search.previewTitle'),
            t('knowledge.documents.inspector.chunkPage', {
              page: result.doc.page,
            }),
          ].join(' · ')
        : t('knowledge.search.previewTitle'),
    actions: result ? <ResultSourceLink kbId={kbId} doc={result.doc} /> : null,
    content: result ? <ResultPreview result={result} {...props} /> : null,
  }
}

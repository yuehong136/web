import type { FC } from 'react'
import { ChevronDown, ChevronUp, LocateFixed, SearchX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, type ButtonProps } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import '@/components/knowledge/document-preview/components/passage.css'

/** An icon button of a reader's toolbar. At an end it stays focusable, so the
 * keyboard does not lose its place. */
export const ReaderButton: FC<
  ButtonProps & { label: string; atEnd?: boolean }
> = ({ label, atEnd = false, onClick, ...props }) => (
  <Tooltip content={label} asChild>
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      {...props}
      className="reader-button"
      aria-label={label}
      aria-disabled={atEnd || undefined}
      onClick={atEnd ? undefined : onClick}
    />
  </Tooltip>
)

/** Back to the cited passage, and through it when it stands in several places. */
export const PassageControls: FC<{
  index: number
  count: number | null
  onGo: (index: number) => void
}> = ({ index, count, onGo }) => {
  const { t } = useTranslation()
  if (!count) return null
  return (
    <div
      role="group"
      aria-label={t('knowledge.preview.passage.label')}
      className="reader-group"
      data-passage-controls
    >
      <ReaderButton
        label={t('knowledge.preview.passage.back')}
        onClick={() => onGo(index)}
      >
        <LocateFixed aria-hidden="true" />
      </ReaderButton>
      {count > 1 && (
        <>
          <ReaderButton
            label={t('knowledge.preview.passage.previous')}
            atEnd={index === 0}
            onClick={() => onGo(index - 1)}
          >
            <ChevronUp aria-hidden="true" />
          </ReaderButton>
          <span className="reader-count" aria-live="polite" aria-atomic="true">
            <span className="sr-only">
              {t('knowledge.preview.passage.position', {
                index: index + 1,
                count,
              })}
            </span>
            <span aria-hidden="true">
              {index + 1} / {count}
            </span>
          </span>
          <ReaderButton
            label={t('knowledge.preview.passage.next')}
            atEnd={index === count - 1}
            onClick={() => onGo(index + 1)}
          >
            <ChevronDown aria-hidden="true" />
          </ReaderButton>
        </>
      )}
    </div>
  )
}

/** Says plainly that the document is shown without its passage. */
export const PassageNotice: FC<{ reason: 'missing' | 'format' | 'unread' }> = ({
  reason,
}) => {
  const { t } = useTranslation()
  return (
    <output className="passage-notice" data-passage-notice={reason}>
      <SearchX className="size-icon-sm" aria-hidden="true" />
      <span>{t(`knowledge.preview.passage.${reason}`)}</span>
    </output>
  )
}

/** The bar over a document without a toolbar of its own. */
export const PassageBar: FC<{
  index: number
  count: number | null
  onGo: (index: number) => void
}> = ({ index, count, onGo }) => {
  const { t } = useTranslation()
  if (count === null) return null
  if (count === 0) return <PassageNotice reason="missing" />
  return (
    <div className="passage-bar">
      <output>{t('knowledge.preview.passage.found')}</output>
      <PassageControls index={index} count={count} onGo={onGo} />
    </div>
  )
}

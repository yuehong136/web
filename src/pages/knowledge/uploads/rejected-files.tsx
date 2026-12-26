import { useTranslation } from 'react-i18next'
import { TriangleAlert } from 'lucide-react'
import {
  UPLOAD_MAX_COUNT,
  type RejectedFile,
  type RejectReason,
} from './upload-rules'

const REASONS: RejectReason[] = [
  'type',
  'size',
  'count',
  'duplicate',
  'unreadable',
]
const SHOWN = 12

/** The files that were left out, by the reason that kept them out. */
export function RejectedFiles({ files }: { files: readonly RejectedFile[] }) {
  const { t } = useTranslation()
  if (!files.length) return null
  return (
    <div className="flex min-w-0 flex-col gap-space-xs text-xs">
      <p className="flex items-center gap-space-xs font-medium text-fg">
        <TriangleAlert
          aria-hidden="true"
          className="size-icon-sm shrink-0 text-warning-fg"
        />
        {t('knowledge.uploads.rejected', { count: files.length })}
      </p>
      <ul className="flex min-w-0 flex-col gap-space-xs">
        {REASONS.map((reason) => {
          const names = files
            .filter((file) => file.reason === reason)
            .map((file) => file.name)
          if (!names.length) return null
          return (
            <li key={reason} className="min-w-0 wrap-anywhere text-fg-muted">
              {t(`knowledge.uploads.reasons.${reason}`, {
                limit: UPLOAD_MAX_COUNT,
                names:
                  names.slice(0, SHOWN).join(t('knowledge.uploads.separator')) +
                  (names.length > SHOWN
                    ? t('knowledge.uploads.more', {
                        count: names.length - SHOWN,
                      })
                    : ''),
              })}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

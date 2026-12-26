import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock, Compass, Copy, Link2, Rocket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, badgeLook } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/lib/toast'
import { copyToClipboard } from '@/lib/utils'
import { checkGraph } from '../validation/graph-checks'
import { GraphIssues } from './graph-issues'
import type { VersionDialogProps } from './index'

export function Publication({
  title,
  isPublished,
  lastPublishedAt,
  tokenReady,
  onPublish,
  publishLoading,
  publishedShareUrl,
  onOpenExplore,
  onOpenWebhook,
  timestamp,
  draft,
  hideModal,
}: VersionDialogProps & { timestamp: Intl.DateTimeFormat }) {
  const { t } = useTranslation()
  const field = useId()
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [published, setPublished] = useState(false)
  // Read once: the canvas cannot be edited behind this dialog.
  const [issues] = useState(() => (draft ? checkGraph(draft()) : []))
  const publish = async () => {
    if (lock.current || publishLoading) return
    lock.current = true
    setBusy(true)
    setPublished(false)
    try {
      const ok = await onPublish(note)
      if (ok === true) setPublished(true)
    } catch {
      toast.error(t('common.operationFailed'))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const copy = async () => {
    if (!publishedShareUrl) return
    try {
      await copyToClipboard(publishedShareUrl)
      toast.success(t('agent.share.copied'))
    } catch {
      toast.error(t('agent.share.copyFailed'))
    }
  }
  const time =
    lastPublishedAt && Number.isFinite(new Date(lastPublishedAt).getTime())
      ? timestamp.format(lastPublishedAt)
      : t('agent.delivery.version.neverPublished')
  return (
    <div className="mx-auto max-w-2xl space-y-space-lg p-space-md sm:p-space-xl">
      <div>
        <div className="flex flex-wrap items-center gap-space-sm">
          <h3 className="text-base font-semibold wrap-anywhere">{title}</h3>
          <Badge {...badgeLook(isPublished ? 'success' : 'secondary')}>
            {t(
              isPublished
                ? 'agent.delivery.version.published'
                : 'agent.delivery.version.unpublished',
            )}
          </Badge>
        </div>
        <p className="mt-space-xs flex items-center gap-space-xs text-sm text-fg-muted">
          <Clock aria-hidden className="size-icon-sm" />
          {t('agent.delivery.version.lastPublished', { time })}
        </p>
      </div>
      <div className="space-y-space-sm">
        <Label htmlFor={field}>{t('agent.delivery.version.releaseNote')}</Label>
        <Textarea
          className="font-normal"
          id={field}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={4}
          placeholder={t('agent.delivery.version.releaseNotePlaceholder')}
        />

        <p className="text-xs leading-relaxed text-fg-muted">
          {t('agent.delivery.version.releaseHint')}
        </p>
      </div>
      {issues.length > 0 && <GraphIssues issues={issues} onOpen={hideModal} />}
      {!tokenReady && (
        <p className="text-xs leading-relaxed text-fg-muted">
          {t('agent.delivery.version.tokenMissing')}
        </p>
      )}
      <Button
        type="button"
        loading={busy || publishLoading}
        onClick={() => void publish()}
      >
        <Rocket aria-hidden />
        {t(
          busy || publishLoading
            ? 'agent.delivery.version.publishing'
            : issues.length
              ? 'agent.delivery.checks.publishAnyway'
              : 'agent.delivery.version.publish',
        )}
      </Button>
      {published && publishedShareUrl && (
        <div className="space-y-space-sm">
          <output className="flex items-center gap-space-xs text-sm font-medium">
            <CheckCircle2
              aria-hidden
              className="size-icon-sm text-success-fg"
            />
            {t('agent.delivery.checkpoint.releaseSuccess')}
          </output>
          <div className="flex flex-wrap gap-space-sm">
            <Button type="button" variant="outline" onClick={() => void copy()}>
              <Copy aria-hidden />
              {t('agent.delivery.version.copyShare')}
            </Button>
            <Button type="button" variant="outline" onClick={onOpenWebhook}>
              <Link2 aria-hidden />
              {t('agent.delivery.version.webhook')}
            </Button>
            <Button type="button" variant="outline" onClick={onOpenExplore}>
              <Compass aria-hidden />
              {t('agent.delivery.version.explore')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

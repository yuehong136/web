import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Link2,
  Rocket,
  Share2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, badgeLook } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/lib/toast'
import { copyToClipboard } from '@/lib/utils'
import { buildAgentShareUrl } from '../share/access'
import { checkGraph } from '../validation/graph-checks'
import { GraphIssues } from './graph-issues'
import type { VersionDialogProps } from './index'

/** Below the button and a list of hints, the news could go unseen. */
const bringIntoView = (element: HTMLElement | null) =>
  element?.scrollIntoView?.({ block: 'nearest' })

export function Publication({
  canvasId,
  title,
  isPublished,
  lastPublishedAt,
  onPublish,
  publishLoading,
  publishedToken,
  onOpenShare,
  onOpenExplore,
  onOpenWebhook,
  timestamp,
  draft,
  hideModal,
}: VersionDialogProps & { timestamp: Intl.DateTimeFormat }) {
  const { t } = useTranslation()
  const field = useId()
  const lock = useRef(false)
  const button = useRef<HTMLButtonElement>(null)
  const tried = useRef(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [published, setPublished] = useState(false)
  // Read once: the canvas cannot be edited behind this dialog.
  const [issues] = useState(() => (draft ? checkGraph(draft()) : []))
  const working = busy || publishLoading
  // At work the button is disabled, and a disabled button drops the focus.
  useEffect(() => {
    if (working || !tried.current) return
    tried.current = false
    if (document.activeElement === document.body)
      button.current?.focus({ preventScroll: true })
  }, [working])
  const publish = async () => {
    if (lock.current || publishLoading) return
    lock.current = true
    tried.current = true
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
    if (!publishedToken) return
    try {
      await copyToClipboard(
        buildAgentShareUrl({
          agentId: canvasId,
          betaToken: publishedToken,
          release: true,
        }),
      )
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
      <Button
        ref={button}
        type="button"
        loading={working}
        onClick={() => void publish()}
      >
        <Rocket aria-hidden />
        {t(
          working
            ? 'agent.delivery.version.publishing'
            : issues.length
              ? 'agent.delivery.checks.publishAnyway'
              : 'agent.delivery.version.publish',
        )}
      </Button>
      {published && (
        <div
          ref={bringIntoView}
          className="scroll-mb-space-xl space-y-space-sm"
        >
          <output className="flex items-center gap-space-xs text-sm font-medium">
            <CheckCircle2
              aria-hidden
              className="size-icon-sm text-success-fg"
            />
            {t('agent.delivery.checkpoint.releaseSuccess')}
          </output>
          <div className="flex flex-wrap gap-space-sm">
            {publishedToken ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void copy()}
              >
                <Copy aria-hidden />
                {t('agent.delivery.version.copyShare')}
              </Button>
            ) : (
              onOpenShare && (
                <Button type="button" variant="outline" onClick={onOpenShare}>
                  <Share2 aria-hidden />
                  {t('agent.shareEmbed.title')}
                </Button>
              )
            )}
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

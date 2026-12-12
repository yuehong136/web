import { Button } from '@/components/ui/button'
import { Badge, badgeLook } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { agentVersionQueryOptions } from '@/hooks/use-agent-query'
import { resolveLocalizedText } from '@/lib/agent'
import { downloadJsonFile } from '@/lib/download'
import { toast } from '@/lib/toast'
import { copyToClipboard } from '@/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Download,
  History,
  Link2,
  Rocket,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { parseDslPayload } from '../adapters/flow'
import { exportDsl } from '../utils/dsl-bridge'

interface Version {
  id: string
  name: string
  createdAt: string | number
  updatedAt?: string | number
  description?: string
  release?: boolean
}

interface PublishConfirmDialogProps {
  canvasId: string
  hideModal?: () => void
  title: string
  versions?: Version[]
  isPublished?: boolean
  lastPublishedAt?: number
  publishLoading?: boolean
  publishedShareUrl?: string
  tokenReady?: boolean
  onPublish: (note: string) => Promise<void>
  onOpenWebhook: () => void
  onOpenExplore: () => void
}

export function VersionDialog({
  canvasId,
  hideModal,
  title,
  versions = [],
  isPublished,
  lastPublishedAt,
  publishLoading,
  publishedShareUrl,
  tokenReady,
  onPublish,
  onOpenWebhook,
  onOpenExplore,
}: PublishConfirmDialogProps) {
  const { t, i18n } = useTranslation()
  const timestamp = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  })
  const queryClient = useQueryClient()
  const [releaseNote, setReleaseNote] = useState('')
  const [hasPublished, setHasPublished] = useState(false)
  const [exportingVersion, setExportingVersion] = useState<string>()

  const handleExport = async (version: Version) => {
    setExportingVersion(version.id)
    try {
      const snapshot = await queryClient.fetchQuery(
        agentVersionQueryOptions(canvasId, version.id),
      )
      const dsl = parseDslPayload(snapshot?.dsl)
      if (!dsl?.graph) {
        toast.error(t('common.operationFailed'))
        return
      }
      const name = resolveLocalizedText(snapshot.title, version.name)
      downloadJsonFile(exportDsl(dsl).graph, `${name}.json`)
    } catch {
      toast.error(t('common.operationFailed'))
    } finally {
      setExportingVersion(undefined)
    }
  }

  const handlePublish = async () => {
    await onPublish(releaseNote)
    setHasPublished(true)
  }

  const handleCopyShareUrl = async () => {
    if (!publishedShareUrl) {
      return
    }

    try {
      await copyToClipboard(publishedShareUrl)
      toast.success(t('agent.share.copied'))
    } catch {
      toast.error(t('agent.share.copyFailed'))
    }
  }

  const versionTime = ({ createdAt, updatedAt }: Version) => {
    const created = new Date(createdAt).getTime()
    if (Number.isFinite(created))
      return t('agent.delivery.version.created', {
        time: timestamp.format(created),
      })
    const updated = new Date(updatedAt ?? '').getTime()
    if (Number.isFinite(updated))
      return t('agent.delivery.version.updated', {
        time: timestamp.format(updated),
      })
    return t('agent.delivery.version.noTime')
  }

  const publishedAtLabel =
    lastPublishedAt && Number.isFinite(new Date(lastPublishedAt).getTime())
      ? timestamp.format(lastPublishedAt)
      : t('agent.delivery.version.neverPublished')
  const showSuccess = hasPublished && Boolean(publishedShareUrl)

  return (
    <Dialog open onOpenChange={() => hideModal?.()}>
      <DialogContent size="xl" className="overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-space-sm">
            <Rocket className="size-5 text-accent-fg" />
            {t('agent.delivery.version.title')}
          </DialogTitle>
        </DialogHeader>

        <div className="grid max-h-[70vh] grid-cols-1 gap-space-lg overflow-auto px-space-lg pb-space-lg lg:grid-cols-[0.9fr_1.1fr]">
          <section className="min-w-0 space-y-space-lg">
            <div className="rounded-radius-lg border border-line bg-sunken p-space-base">
              <div className="flex items-start justify-between gap-space-sm">
                <div className="min-w-0 wrap-anywhere">
                  <p className="text-sm text-fg-subtle">
                    {t('agent.delivery.version.asset')}
                  </p>
                  <p className="mt-space-xs text-base font-semibold text-fg">
                    {title}
                  </p>
                </div>
                <Badge {...badgeLook(isPublished ? 'success' : 'secondary')}>
                  {isPublished
                    ? t('agent.delivery.version.published')
                    : t('agent.delivery.version.unpublished')}
                </Badge>
              </div>
              <p className="mt-space-md flex items-center gap-space-xs text-sm text-fg-muted">
                <Clock className="h-4 w-4" />
                {t('agent.delivery.version.lastPublished', {
                  time: publishedAtLabel,
                })}
              </p>
            </div>

            <div className="space-y-space-sm">
              <p className="text-sm font-medium text-fg">
                {t('agent.delivery.version.releaseNote')}
              </p>
              <Textarea
                value={releaseNote}
                onChange={(event) => setReleaseNote(event.target.value)}
                rows={4}
                placeholder={t('agent.delivery.version.releaseNotePlaceholder')}
              />
              <p className="text-xs text-fg-muted">
                {t('agent.delivery.version.releaseHint')}
              </p>
            </div>

            {!tokenReady ? (
              <div className="rounded-radius-md border border-line-subtle bg-sunken p-space-sm text-sm text-fg-muted">
                {t('agent.delivery.version.tokenMissing')}
              </div>
            ) : null}

            <Button
              onClick={() => void handlePublish()}
              disabled={publishLoading}
            >
              <Rocket className="mr-space-xs h-4 w-4" />
              {publishLoading
                ? t('agent.delivery.version.publishing')
                : t('agent.delivery.version.publish')}
            </Button>

            {showSuccess ? (
              <div className="space-y-space-sm rounded-radius-lg border border-line bg-sunken p-space-base">
                <div className="flex items-center gap-space-xs text-sm font-medium text-fg">
                  <CheckCircle2 className="h-4 w-4 text-success-fg" />
                  {t('agent.delivery.version.publishDone')}
                </div>
                <p className="text-xs break-all text-fg-muted">
                  {publishedShareUrl}
                </p>
                <div className="flex flex-wrap gap-space-sm">
                  <Button
                    variant="outline"
                    onClick={() => void handleCopyShareUrl()}
                  >
                    <Copy className="mr-space-xs h-4 w-4" />
                    {t('agent.delivery.version.copyShare')}
                  </Button>
                  <Button variant="outline" onClick={onOpenWebhook}>
                    <Link2 className="mr-space-xs h-4 w-4" />
                    {t('agent.delivery.version.webhook')}
                  </Button>
                  <Button variant="outline" onClick={onOpenExplore}>
                    <Compass className="mr-space-xs h-4 w-4" />
                    {t('agent.delivery.version.explore')}
                  </Button>
                </div>
              </div>
            ) : null}
          </section>

          <section className="min-w-0 space-y-space-sm">
            <div className="flex items-center gap-space-xs text-sm font-medium text-fg">
              <History className="h-4 w-4" />
              {t('agent.delivery.version.history')}
            </div>
            {versions.length === 0 ? (
              <div className="rounded-radius-lg border border-line-subtle bg-sunken p-space-lg text-center text-sm text-fg-muted">
                {t('agent.delivery.version.historyEmpty')}
              </div>
            ) : (
              <div className="space-y-space-sm">
                {versions.map((version) => (
                  <div
                    key={version.id}
                    className="rounded-radius-lg border border-line bg-sunken p-space-base"
                  >
                    <div className="flex items-start justify-between gap-space-sm">
                      <div className="min-w-0 wrap-anywhere">
                        <p className="font-medium text-fg">{version.name}</p>
                        <p className="mt-space-xs text-sm text-fg-muted">
                          {versionTime(version)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-space-xs">
                        {version.release ? (
                          <Badge tone="success">
                            {t('agent.delivery.version.releasedBadge')}
                          </Badge>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('agents.exportJson')}
                          title={t('agents.exportJson')}
                          loading={exportingVersion === version.id}
                          disabled={Boolean(exportingVersion)}
                          onClick={() => void handleExport(version)}
                        >
                          <Download className="size-icon-md" aria-hidden />
                        </Button>
                      </div>
                    </div>
                    {version.description ? (
                      <p className="mt-space-sm text-sm wrap-anywhere text-fg-subtle">
                        {version.description}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ChevronRight,
  Columns2,
  GitBranch,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  ScanEye,
  Trash2,
} from 'lucide-react'
import type { EditItem } from '@/api/image-edits'
import { DocumentImageFeedback } from '@/components/knowledge/document-image'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useDocumentImage } from '@/hooks/use-document-image'
import { inProgress, useEditUsage } from '@/hooks/use-edit-request'
import { useImageBatch } from '@/hooks/use-image-generation-request'
import {
  BatchUsage,
  ImageUsageDialog,
  ImageUsageReport,
} from '@/pages/images/batch-usage'
import { editable, editNs as k } from '@/pages/images/edit-geometry'
import type { Session } from '@/pages/images/use-edit-session'
import { ns, WorkError } from '@/pages/images/work-feedback'

export function Candidate({
  d,
  file,
  source,
}: {
  d: Session
  file: string
  source: string
}) {
  const { t } = useTranslation()
  const [before, show] = useState(false)
  const [broken, setBroken] = useState(false)
  const image = useDocumentImage({
    kind: 'runtime',
    fileId: before ? source : file,
  })
  return (
    <div className="edit-stage">
      <div className="edit-tools">
        <div className="edit-row">
          <Button
            type="button"
            size="sm"
            variant={before ? 'secondary' : 'ghost'}
            aria-pressed={before}
            onClick={() => show(true)}
          >
            {t(k + 'source')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={!before ? 'secondary' : 'ghost'}
            aria-pressed={!before}
            onClick={() => show(false)}
          >
            {t(k + 'after')}
          </Button>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            d.s.compare([
              { id: source, label: t(k + 'source') },
              { id: file, label: t(k + 'after') },
            ])
          }
        >
          <Columns2 />
          {t('studio.images.compare')}
        </Button>
      </div>
      <div className="edit-viewport">
        {!image.objectUrl ? (
          <DocumentImageFeedback image={image} />
        ) : broken ? (
          <p role="alert">{t('common.documentImage.unavailable')}</p>
        ) : (
          <img
            className="edit-image"
            src={image.objectUrl}
            alt={t(k + (before ? 'source' : 'after'))}
            onError={() => setBroken(true)}
          />
        )}
      </div>
      <div className="edit-status">
        <p>
          {t(
            k +
              ((d.item?.original ?? d.active).mode === 'strict'
                ? 'protected'
                : 'advice'),
          )}
        </p>
      </div>
    </div>
  )
}
type DraftRef = { work: string; draft: string }
function DraftReport({ work, draft }: DraftRef) {
  const { t } = useTranslation()
  const query = useEditUsage(work, draft)
  return <ImageUsageReport query={query} hint={t(k + 'usageHint')} />
}
export function DraftUsage(refs: DraftRef) {
  const { t } = useTranslation()
  const title = t(k + 'usage')
  return (
    <ImageUsageDialog
      title={title}
      label={<span className="edit-usage-label">{title}</span>}
      description={t(k + 'usageScope')}
    >
      <DraftReport {...refs} />
    </ImageUsageDialog>
  )
}
function Usage({ item }: { item: EditItem }) {
  const batch = useImageBatch(
    !inProgress(item) && item.batch_id ? item.batch_id : undefined,
  )
  return batch.data ? <BatchUsage batch={batch.data} /> : null
}
function Failure({ item }: { item: EditItem }) {
  const { t } = useTranslation()
  const code = item.error_code
  const known = [
    'model_unavailable',
    'edit_unsupported',
    'selection_mismatch',
    'plan_changed',
    'plan_expired',
    'source_unavailable',
  ]
  if (code && known.includes(code)) return <p>{t(ns + 'errors.' + code)}</p>
  const reason =
    code === 'earlier_unknown' || code === 'draft_changed' ? code : item.state
  return <p>{t(k + 'hintState.' + reason)}</p>
}

export function Status({
  d,
  item,
  viewing,
  toggle,
}: {
  d: Session
  item: EditItem
  viewing: boolean
  toggle: () => void
}) {
  const { t } = useTranslation()
  const [ask, confirm] = useState<'discard' | 'original'>()
  const blocked = !d.synced || d.blocked
  const old = item.original
  return (
    <section className="edit-result">
      <div className="edit-row flex-wrap justify-between">
        <strong className="edit-row edit-tag" data-state={item.state}>
          {inProgress(item) && (
            <LoaderCircle className="size-icon-sm motion-safe:animate-spin" />
          )}
          {t(k + 'status.' + item.state)}
        </strong>
        <Usage item={item} />
      </div>
      <p className="truncate" title={item.model_name}>
        {item.model_name}
      </p>
      {item.state === 'ready' ? (
        <>
          {item.stale && (
            <div className="edit-warning">
              <strong>{t(k + 'changed')}</strong>
              {old && (
                <div className="edit-instructions">
                  <p>{old.prompt}</p>
                  {old.marks.map(
                    (m, i) =>
                      m.note && (
                        <p key={i}>
                          {i + 1}. {m.note}
                        </p>
                      ),
                  )}
                </div>
              )}
            </div>
          )}
          {viewing && <p>{t(k + 'newBranch')}</p>}
          <div className="edit-row flex-wrap">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={d.blocked}
              onClick={toggle}
            >
              <ScanEye />
              {t(k + (viewing ? 'inspect' : 'backToCandidate'))}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => confirm('discard')}
              disabled={blocked}
            >
              <Trash2 />
              {t(k + 'discard')}
            </Button>
          </div>
          {viewing && (
            <Button
              type="button"
              size="sm"
              disabled={blocked}
              onClick={() => {
                if (item.stale) confirm('original')
                else void d.act('accept', [item])
              }}
            >
              <GitBranch />
              {t(k + (item.stale ? 'original' : 'accept'))}
            </Button>
          )}
        </>
      ) : item.state === 'accepted' ? (
        <>
          <p>{t(k + 'adopted')}</p>
          {item.accepted_version_id && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={d.blocked}
              onClick={() => d.s.exitEdits(item.accepted_version_id!)}
            >
              {t(k + 'openVersion')}
              <ChevronRight />
            </Button>
          )}
        </>
      ) : (
        <>
          <Failure item={item} />
          {item.state === 'waiting' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={blocked}
              onClick={() => void d.act('cancel', [item])}
            >
              {t(k + 'cancel')}
            </Button>
          )}
          {editable(item) && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!d.canReview || !!d.issue([d.active])}
              onClick={() => void d.review([d.active])}
            >
              <RotateCcw />
              {t(k + 'retry')}
            </Button>
          )}
        </>
      )}
      <ConfirmDialog
        open={!!ask}
        onOpenChange={(open) => {
          if (!open) confirm(undefined)
        }}
        title={t(k + (ask ?? 'discard'))}
        variant={ask === 'discard' ? 'destructive' : 'default'}
        description={t(k + (ask ?? 'discard') + 'Hint')}
        confirmLabel={t(k + (ask ?? 'discard'))}
        onConfirm={() => {
          void d.act(
            ask === 'discard' ? 'discard' : 'accept',
            [item],
            ask === 'original',
          )
          confirm(undefined)
        }}
      />
    </section>
  )
}

export function EditFooter({ d }: { d: Session }) {
  const { t } = useTranslation()
  const count = d.selected.length
  const issue = d.issue(d.selected)
  const queue = d.row?.items.filter((i) => i.state === 'waiting') ?? []
  const ready = d.ready.length
  const disabled = !d.synced || d.blocked
  const error = d.decide.error ?? d.plan.error
  return (
    <footer className="edit-bottom">
      {error && <WorkError error={error} />}
      {ready > 0 && (
        <Button
          type="button"
          size="sm"
          disabled={disabled}
          onClick={() => void d.act('accept', d.ready)}
        >
          <Check />
          {t(k + 'acceptSelected', { count: ready })}
        </Button>
      )}
      {d.activity ? (
        <div className="edit-row flex-wrap justify-between">
          <output className="edit-row text-xs">
            <LoaderCircle className="size-icon-sm motion-safe:animate-spin" />
            {t(k + 'working', {
              count: d.row?.items.filter(inProgress).length,
            })}
          </output>
          {queue.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => void d.act('cancel', queue)}
            >
              {t(k + 'cancelBatch', { count: queue.length })}
            </Button>
          )}
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={t(k + 'refresh')}
            disabled={d.current.isFetching}
            onClick={() => void d.current.refetch()}
          >
            <RefreshCw />
          </Button>
        </div>
      ) : count > 0 || (!d.item && !ready) ? (
        <>
          {issue && <p className="edit-help">{t(k + issue)}</p>}
          <Button
            size="sm"
            type="button"
            variant={ready ? 'outline' : 'default'}
            disabled={!d.canReview || !!issue}
            onClick={() => void d.review(d.selected)}
          >
            {d.plan.isPending ? (
              <LoaderCircle className="motion-safe:animate-spin" />
            ) : (
              <ScanEye />
            )}
            {t(k + 'review', { count })}
          </Button>
        </>
      ) : (
        !ready && (
          <p className="edit-help">
            {t(k + (d.item?.state === 'ready' ? 'groupHint' : 'again'))}
          </p>
        )
      )}
    </footer>
  )
}

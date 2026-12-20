import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Check, Download, Layers, X } from 'lucide-react'
import type { BoardId, LayoutProof } from '@/api/image-layouts'
import { Button } from '@/components/ui/button'
import { ModalDescription, ModalTitle } from '@/components/ui/modal-primitives'
import {
  useCandidateStatus,
  useDeliveryRequests,
  useLayoutProof,
} from '@/hooks/use-layout-request'
import { createSubmissionIds } from '@/lib/submission-ids'
import { CandidateReview } from '@/pages/images/candidate-review'
import { DraftBar, layoutNs as key } from '@/pages/images/draft-bar'
import type { ImageModel } from '@/pages/images/draft'
import { LayoutCanvas, layoutIssue } from '@/pages/images/layout-canvas'
import { TemplateAction } from '@/pages/images/template-action'
import { TemplateFields } from '@/pages/images/template-fields'
import { layoutObjects } from '@/pages/images/layout-objects'
import { LayoutControls } from '@/pages/images/layout-controls'
import { boardNames, isDraftConflict } from '@/pages/images/use-studio-draft'
import type { Studio } from '@/pages/images/use-version-studio'
import { ns, WorkError } from '@/pages/images/work-feedback'
import '@/pages/images/layout-studio.css'

function Delivery({
  studio: s,
  proof,
  disabled,
  conflict,
  select,
}: {
  studio: Studio
  proof?: LayoutProof
  disabled: boolean
  conflict: () => void
  select: (id: BoardId) => void
}) {
  const { t } = useTranslation()
  const { publish, pack } = useDeliveryRequests(s.work.id)
  const [ids] = useState(() => createSubmissionIds<unknown>())
  const lock = useRef(false)
  const draft = s.draft.confirmed
  const count = s.draft.live.boards.filter((item) => item.selected).length
  const issue = proof?.boards.find((item) => item.selected && item.error)
  const done =
    proof?.delivery ??
    (proof?.plan_digest === publish.variables?.review.plan_digest
      ? publish.data
      : undefined)
  const current =
    !disabled &&
    proof?.can_publish &&
    done &&
    draft &&
    done.draft_id === draft.id &&
    done.revision === draft.revision &&
    s.draft.synced
  const busy = s.isBusy || pack.isPending || publish.isPending
  const save = async () => {
    if (!draft || !proof?.can_publish || disabled || busy || lock.current)
      return
    lock.current = true
    s.setSubmitting(true)
    const identity = [draft.id, draft.revision, proof.plan_digest]
    try {
      await publish.mutateAsync({
        draft,
        review: proof,
        request_id: ids.request(identity),
      })
      ids.confirm(identity)
      pack.reset()
    } catch (error) {
      if (isDraftConflict(error)) conflict()
    } finally {
      lock.current = false
      s.setSubmitting(false)
    }
  }
  const download = async () => {
    if (!current || busy || lock.current) return
    lock.current = true
    s.setSubmitting(true)
    try {
      const zip = await pack.mutateAsync(done.version_ids)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(zip)
      link.download =
        'artwork-' + done.artwork_id.slice(0, 8) + '-' + done.revision + '.zip'
      try {
        link.click()
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      }
    } catch {
      // Keep the published version ids. Retrying the pack never derives again.
    } finally {
      lock.current = false
      s.setSubmitting(false)
    }
  }
  return (
    <footer className="layout-delivery">
      <div className="layout-receipt">
        {current ? (
          <>
            <output>
              <Check className="size-icon-sm" />
              {t(
                key +
                  (proof?.delivery ? 'delivery.previous' : 'delivery.saved'),
                { count },
              )}
            </output>
            {boardNames.map(
              (id) =>
                done.boards[id] && (
                  <Button
                    type="button"
                    size="sm"
                    variant="link"
                    key={id}
                    disabled={busy}
                    onClick={() => s.choose(done.boards[id]!)}
                  >
                    {t(key + 'delivery.view', {
                      board: t(key + 'board.' + id),
                    })}
                  </Button>
                ),
            )}
          </>
        ) : issue ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-danger-fg"
            onClick={() => select(issue.id)}
          >
            {t(key + 'board.' + issue.id) +
              ' · ' +
              t(layoutIssue(issue.error!))}
          </Button>
        ) : (
          <span>
            {s.draft.live.template && count
              ? t(ns + 'template.delivery', {
                  count,
                  images:
                    s.draft.live.output?.layers.filter(
                      (l) => l.z_index && l.visible && l.opacity && !l.text,
                    ).length ?? 0,
                  fields: s.draft.live.template.fields.length,
                })
              : t(key + (count ? 'delivery.info' : 'delivery.empty'), {
                  count,
                })}
          </span>
        )}
        {publish.isError && !isDraftConflict(publish.error) && (
          <WorkError error={publish.error} />
        )}
        {current && pack.isError && (
          <span role="alert" className="text-danger-fg">
            {t(key + 'delivery.packError')}
          </span>
        )}
      </div>
      {current ? (
        <Button
          type="button"
          size="sm"
          disabled={busy}
          loading={pack.isPending}
          onClick={() => void download()}
        >
          <Download />
          {t(key + 'delivery.pack')}
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled={disabled || busy || !proof?.can_publish}
          loading={publish.isPending}
          onClick={() => void save()}
        >
          <Layers />
          {t(key + 'delivery.publish', { count })}
        </Button>
      )}
    </footer>
  )
}

export function LayoutStudio({
  studio: s,
  models,
}: {
  studio: Studio
  models: ImageModel[]
}) {
  const { t } = useTranslation()
  const { draft, work } = s
  const { live, confirmed } = draft
  const [active, select] = useState<BoardId>('square')
  const panel = useRef<HTMLElement>(null)
  const board = live.boards.find((item) => item.id === active)!
  const [original, setOriginal] = useState<string>()
  const [refresh, bump] = useState(0)
  const [failed, setFailed] = useState<{ id: string; revision: number }>()
  const latest = useCandidateStatus(work.id, confirmed, refresh)
  const observed = latest.data
  const conflict =
    !!confirmed &&
    ((failed?.id === confirmed.id && failed.revision === confirmed.revision) ||
      (!!observed && observed.revision !== confirmed.revision))
  const row = observed && !conflict ? observed : confirmed
  const candidate = row?.candidate
  const canCompare =
    candidate?.state === 'succeeded' && !candidate.accepted && !candidate.stale
  const tentative =
    canCompare && original !== candidate.id ? candidate.id : undefined
  const proof = useLayoutProof(
    work.id,
    row,
    draft.synced && !conflict,
    tentative,
  )
  const changed = conflict || isDraftConflict(proof.error)
  const ready =
    draft.synced &&
    !changed &&
    !latest.isError &&
    !!observed &&
    !proof.isFetching &&
    !proof.isPlaceholderData &&
    !!proof.data &&
    !proof.isError
  const current = proof.data?.boards.find((item) => item.id === active)
  const visible = layoutObjects(live, active)
  const [object, setObject] = useState<string>()
  function focusField(id: string) {
    setObject(id)
    const input = panel.current?.querySelector<HTMLTextAreaElement>(
      'textarea[data-field-id="' + id + '"]',
    )
    if (input) {
      input.focus()
      input.select()
    }
  }
  const target = (
    visible.find((item) => item.layer_id === object) ??
    live.template?.fields[0] ??
    visible.find((item) => !item.text) ??
    visible[0]
  )?.layer_id
  const watching = !!candidate && !candidate.accepted
  const previewOK =
    !!proof.data?.deliverables &&
    proof.data.boards.every(
      (item) => !item.selected || (!!item.png && !item.error),
    )
  const loading =
    !changed &&
    draft.online &&
    !draft.failure &&
    !draft.invalid &&
    (draft.unsynced || proof.isFetching)
  return (
    <>
      <header className="work-top layout-header">
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          title={t(key + 'back')}
          aria-label={t(key + 'back')}
          disabled={s.isBusy}
          onClick={() =>
            live.template ? s.leave.request(draft.exit) : draft.exit()
          }
        >
          <ArrowLeft />
        </Button>
        <ModalTitle className="truncate text-base font-semibold">
          {t(key + 'open')}
        </ModalTitle>
        <span className="min-w-0 flex-1 truncate text-xs text-fg-muted">
          {work.title || t(ns + 'untitled')}
        </span>
        <TemplateAction studio={s} />
        {s.selected && (
          <span className="work-index">{'V' + s.selected.number}</span>
        )}
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={t('common.close')}
          disabled={s.isBusy}
          onClick={s.requestClose}
        >
          <X />
        </Button>
      </header>
      <ModalDescription className="sr-only">{t(key + 'hint')}</ModalDescription>
      <DraftBar
        draft={draft}
        disabled={s.isBusy}
        remoteConflict={changed}
        hasCandidate={!!candidate}
      />
      <div className="work-body layout-body">
        <LayoutCanvas
          draft={draft}
          board={board}
          select={select}
          proof={proof.data}
          loading={loading}
          disabled={s.isBusy}
          choice={
            canCompare ? (tentative ? 'candidate' : 'original') : undefined
          }
          choose={(choice) =>
            setOriginal(choice === 'original' ? candidate?.id : undefined)
          }
          target={target}
          focusField={focusField}
        />
        <aside
          ref={panel}
          tabIndex={-1}
          className="layout-panel focus-ring"
          aria-label={t(key + 'settings')}
        >
          {latest.isError && (
            <WorkError
              error={latest.error}
              retry={() => void latest.refetch()}
            />
          )}
          {proof.isError && !changed && (
            <WorkError error={proof.error} retry={() => void proof.refetch()} />
          )}
          {current?.png && current.error && (
            <div role="alert" className="template-collision">
              {t(layoutIssue(current.error))}
              {current.issue_layer_id && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => focusField(current.issue_layer_id!)}
                >
                  {t(ns + 'template.locate')}
                </Button>
              )}
            </div>
          )}
          {current?.warnings.map((code) => (
            <div className="layout-warning" key={code}>
              {t(layoutIssue(code))}
            </div>
          ))}
          {live.template && !watching && (
            <fieldset disabled={s.isBusy} className="min-w-0">
              <TemplateFields
                draft={draft}
                board={board}
                target={target}
                select={setObject}
              />
            </fieldset>
          )}
          {!!live.output && (s.support.background || candidate) && (
            <CandidateReview
              key={confirmed?.id}
              work={work.id}
              draft={draft}
              row={row}
              disabled={
                s.isBusy ||
                !draft.synced ||
                changed ||
                proof.isFetching ||
                latest.isError ||
                !observed
              }
              preview={ready && previewOK}
              canAccept={!!tentative && ready && previewOK}
              refresh={() => bump((n) => n + 1)}
              submitting={s.setSubmitting}
              models={models.filter(
                (item) => item.image_generation.layout_background,
              )}
            />
          )}
          <fieldset disabled={s.isBusy} className="min-w-0">
            {live.template && watching && (
              <TemplateFields
                draft={draft}
                board={board}
                target={target}
                select={setObject}
              />
            )}
            <LayoutControls
              draft={draft}
              board={board}
              proof={current}
              candidate={!!(tentative || candidate?.accepted)}
              target={target}
              select={setObject}
            />
          </fieldset>
        </aside>
      </div>
      {watching ? (
        <footer className="layout-delivery">
          <span>{t(key + 'delivery.reviewHint')}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const target = panel.current
              if (!target) return
              target.scrollTop = 0
              target.focus({ preventScroll: true })
              target.scrollIntoView({ block: 'nearest' })
            }}
          >
            {t(key + 'delivery.review')}
          </Button>
        </footer>
      ) : (
        <Delivery
          studio={s}
          proof={proof.data}
          disabled={!ready}
          conflict={() =>
            setFailed(
              confirmed && { id: confirmed.id, revision: confirmed.revision },
            )
          }
          select={select}
        />
      )}
    </>
  )
}

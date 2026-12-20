import { useId, useEffect, useState } from 'react'
import { Label } from '@/components/ui/label'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  Clock3,
  LoaderCircle,
  Send,
  TriangleAlert,
} from 'lucide-react'
import type { EditConsent, EditPlan } from '@/api/image-edits'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  ModalRoot,
  ModalContent,
  ModalDescription,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { formatImageCost } from '@/lib/image-cost'
import { layoutNs } from '@/pages/images/draft-bar'
import { editNs as k } from '@/pages/images/edit-geometry'
import type { Session } from '@/pages/images/use-edit-session'
import { WorkError } from '@/pages/images/work-feedback'

const bg = layoutNs + 'background.'
function Estimate({ items }: { items: EditPlan['items'] }) {
  const { t, i18n } = useTranslation()
  if (items.some((i) => i.quote_kind === 'unknown'))
    return <span>{t(bg + 'unknownCost')}</span>
  if (items.some((i) => i.quote_kind === 'metered'))
    return <span>{t(bg + 'metered')}</span>
  const usd = items.every((e) => e.estimated_cost_usd !== null)
  const cny = items.every((e) => e.estimated_cost_cny !== null)
  if (!usd && !cny) return <span>{t(bg + 'unknownCost')}</span>
  const total = items.reduce(
    (n, i) => n + (cny ? i.estimated_cost_cny! : i.estimated_cost_usd!),
    0,
  )
  return (
    <strong>
      {t(bg + 'estimate', {
        value: formatImageCost(i18n.language, total, cny ? 'CNY' : 'USD'),
      })}
    </strong>
  )
}

function Preview({
  d,
  entry,
}: {
  d: Session
  entry: EditPlan['items'][number]
}) {
  const { t, i18n } = useTranslation()
  const row = d.plan.variables?.[0]
  const task = row?.state.tasks.find((task) => task.id === entry.task_id)
  if (!task) return null
  const n = row!.state.tasks.indexOf(task) + 1
  const version = d.number(task.version_id)
  return (
    <article className="edit-preview">
      <img
        src={'data:image/png;base64,' + entry.preview}
        alt={t(k + 'proof', { n })}
      />
      <div className="edit-stack min-w-0">
        <div className="edit-row flex-wrap">
          <strong>{t(k + 'task', { n })}</strong>
          {version && <span className="work-index">{'V' + version}</span>}
          <span>{t(k + 'method.' + entry.method)}</span>
          {entry.overlap && (
            <TriangleAlert
              className="size-icon-sm text-warning-fg"
              aria-label={t(k + 'overlap')}
            />
          )}
        </div>
        <div className="edit-row flex-wrap text-xs text-fg-muted">
          <span>{entry.size.join(' × ')}</span>
          <ArrowRight className="size-icon-xs" />
          <span>
            {entry.target.join(' × ') +
              ' · ' +
              entry.params.output_format.toUpperCase()}
          </span>
          {entry.params.quality && <span>{t(bg + 'low')}</span>}
        </div>
        <p className="edit-help">{t(k + 'scope.' + entry.method)}</p>
        {entry.selected_pixels !== null && (
          <p className="edit-help">
            {t(k + 'maskSize', {
              share: (
                entry.selected_pixels /
                (entry.size[0] * entry.size[1])
              ).toLocaleString(i18n.language, {
                style: 'percent',
                maximumSignificantDigits: 3,
              }),
              size: entry.size.join(' × '),
              edge: entry.feather_px
                ? t(k + 'feather') + ' ' + entry.feather_px + ' px'
                : t(k + 'hardEdge'),
            })}
          </p>
        )}
        <div className="edit-instructions">
          {task.prompt.trim() && <p>{task.prompt.trim()}</p>}
          {task.marks.map(
            (m, i) =>
              m.note.trim() && (
                <p key={i}>
                  {i + 1}. {m.note.trim()}
                </p>
              ),
          )}
        </div>
        <div className="text-xs text-fg-muted">
          <Estimate items={[entry]} />
        </div>
      </div>
    </article>
  )
}

export function EditApproval({ d, plan }: { d: Session; plan: EditPlan }) {
  const { t, i18n } = useTranslation()
  const label = useId()
  const [expired, expire] = useState(false)
  const [checks, check] = useState<EditConsent>({
    confirm_overlap: false,
    confirm_unknown: false,
    confirm_unpriced: false,
  })
  useEffect(() => {
    const timer = window.setTimeout(
      () => expire(true),
      Math.max(0, Date.parse(plan.expires_at) - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [plan.expires_at])
  const required: (keyof EditConsent)[] = []
  if (plan.items.some((i) => i.quote_kind !== 'per_image'))
    required.push('confirm_unpriced')
  if (plan.items.some((i) => i.overlap)) required.push('confirm_overlap')
  if (plan.items.some((i) => i.unknown_retry)) required.push('confirm_unknown')
  const busy = d.run.isPending
  const close = () => {
    if (!busy) {
      d.plan.reset()
      d.run.reset()
    }
  }
  return (
    <ModalRoot
      open
      onOpenChange={(open, event) => {
        if (busy) event.cancel()
        else if (!open) close()
      }}
    >
      <ModalContent className="edit-approval flex max-w-3xl flex-col overflow-hidden max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none">
        <header className="edit-stack border-b border-line-subtle p-space-md">
          <ModalTitle className="text-base font-semibold">
            {t(k + 'check')}
          </ModalTitle>
          <div className="edit-row flex-wrap text-sm">
            <ProviderLogo provider={plan.provider} size="xs" tile={false} />
            <strong>{plan.provider + ' · ' + plan.model_name}</strong>
            <span className="text-fg-muted">{d.model?.instance_name}</span>
          </div>
          <ModalDescription className="text-xs text-fg-muted">
            {t(k + 'sends', {
              calls: plan.provider_calls,
              sources: plan.sent_images,
              outputs: plan.billable_image_limit,
            })}
          </ModalDescription>
          <p className="edit-help">{t(k + 'newBranch')}</p>
        </header>
        <div className="edit-proof-list">
          {plan.items.map((i) => (
            <Preview key={i.task_id} d={d} entry={i} />
          ))}
        </div>
        <footer className="edit-stack border-t border-line-subtle p-space-md">
          <div className="edit-row flex-wrap justify-between text-sm">
            <Estimate items={plan.items} />
            <span className="edit-row text-xs text-fg-muted">
              <Clock3 className="size-icon-xs" />
              {expired
                ? t(bg + 'expired')
                : t(bg + 'until', {
                    time: new Date(plan.expires_at).toLocaleTimeString(
                      i18n.language,
                    ),
                  })}
            </span>
          </div>
          {required.map((name) => (
            <Label key={name} htmlFor={label + name} className="edit-consent">
              <Checkbox
                id={label + name}
                aria-label={t(k + name)}
                checked={checks[name]}
                disabled={busy}
                onCheckedChange={(v) => check((old) => ({ ...old, [name]: v }))}
              />
              {t(k + name)}
            </Label>
          ))}
          {!d.valid && !busy && (
            <p role="alert" className="text-xs text-warning-fg">
              {t(k + 'invalid')}
            </p>
          )}
          {d.run.error && <WorkError error={d.run.error} />}
          <div className="edit-row justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={close}
              disabled={busy}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                busy ||
                expired ||
                !d.valid ||
                required.some((name) => !checks[name])
              }
              onClick={() => void d.approve(checks)}
            >
              {busy ? (
                <LoaderCircle className="motion-safe:animate-spin" />
              ) : (
                <Send />
              )}
              {t(k + 'send', { count: plan.provider_calls })}
            </Button>
          </div>
        </footer>
      </ModalContent>
    </ModalRoot>
  )
}

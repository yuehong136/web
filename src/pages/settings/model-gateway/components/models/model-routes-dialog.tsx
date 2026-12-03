import { useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { GatewayCatalog } from '@/api/model-gateway'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useUpdateGatewaySettings } from '@/hooks/use-model-gateway-request'
import { getMutationErrorNotice } from '@/lib/mutation-error-feedback'
import { toast } from '@/lib/toast'
import { isCallable } from '../../catalog'
import {
  MAX_MODEL_ROUTES,
  answerOf,
  routeDrafts,
  routeProblems,
  routesOf,
  type RouteDraft,
} from '../../model-routes'
import { PREFIX, gatewayErrorKey } from '../../utils'
import { ModelChoice } from '../model-choice'

/** Names two coding agents call when nobody told them a model. */
const PRESETS = ['claude-*', 'gpt-*']

const ROUTES = `${PREFIX}.models.routes`

/**
 * The model routes of the tenant: which model answers a name that is no
 * model here. Rules are tried top to bottom, so their order is part of them.
 */
export function ModelRoutesDialog({
  catalog,
  onClose,
}: {
  catalog: GatewayCatalog
  onClose: () => void
}) {
  const { t } = useTranslation()
  const mutation = useUpdateGatewaySettings()
  const [drafts, setDrafts] = useState<RouteDraft[]>(() =>
    routeDrafts(catalog.model_routes),
  )
  const nextId = useRef(drafts.length)
  const [checked, setChecked] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [probe, setProbe] = useState('')
  const pending = mutation.isPending
  const models = catalog.models.filter(isCallable)
  const problems = routeProblems(drafts)
  const full = drafts.length >= MAX_MODEL_ROUTES

  const change = (next: RouteDraft[]) => {
    setDrafts(next)
    setErrorKey(null)
  }
  const add = (pattern = '') =>
    change([...drafts, { id: nextId.current++, pattern, model: '' }])
  const patch = (id: number, values: Partial<RouteDraft>) =>
    change(
      drafts.map((draft) =>
        draft.id === id ? { ...draft, ...values } : draft,
      ),
    )
  const move = (index: number, by: -1 | 1) => {
    const next = [...drafts]
    const [draft] = next.splice(index, 1)
    next.splice(index + by, 0, draft)
    change(next)
  }

  const close = () => {
    if (!pending) onClose()
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setChecked(true)
    if (problems.size > 0) return
    try {
      await mutation.mutateAsync({ model_routes: routesOf(drafts) })
      toast.success(t(`${PREFIX}.messages.saved`))
      onClose()
    } catch (error) {
      if (getMutationErrorNotice(error))
        setErrorKey(gatewayErrorKey(error, 'routes'))
    }
  }

  const name = probe.trim()
  const answer = name ? answerOf(name, catalog.models, routesOf(drafts)) : null

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      <DialogContent size="lg" showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{t(`${ROUTES}.title`)}</DialogTitle>
          <DialogDescription>{t(`${ROUTES}.description`)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-space-lg">
            {drafts.length === 0 ? (
              <p className="rounded-radius-md border border-dashed border-line px-space-md py-space-lg text-center text-sm text-fg-muted">
                {t(`${ROUTES}.empty`)}
              </p>
            ) : (
              <ol className="flex flex-col gap-space-sm">
                {drafts.map((draft, index) => {
                  const problem = checked ? problems.get(draft.id) : undefined
                  const label = draft.pattern.trim() || String(index + 1)
                  return (
                    <li key={draft.id} className="space-y-space-2xs">
                      <div className="flex flex-wrap items-center gap-space-sm">
                        <span
                          aria-hidden="true"
                          className="w-5 text-right text-xs text-fg-subtle tabular-nums"
                        >
                          {index + 1}
                        </span>
                        <Input
                          className="min-w-40 flex-1 basis-40 font-mono"
                          aria-label={t(`${ROUTES}.pattern`, {
                            index: index + 1,
                          })}
                          aria-invalid={
                            problem === 'pattern' || problem === 'duplicate'
                              ? true
                              : undefined
                          }
                          placeholder={t(`${ROUTES}.patternPlaceholder`)}
                          value={draft.pattern}
                          maxLength={128}
                          disabled={pending}
                          onChange={(event) =>
                            patch(draft.id, { pattern: event.target.value })
                          }
                        />
                        <ArrowRight
                          className="size-icon-sm shrink-0 text-fg-subtle"
                          aria-hidden="true"
                        />
                        <div className="min-w-40 flex-1 basis-40">
                          <ModelChoice
                            models={models}
                            value={draft.model}
                            disabled={pending}
                            ariaLabel={t(`${ROUTES}.model`, { name: label })}
                            placeholder={t(`${ROUTES}.modelPlaceholder`)}
                            onChange={(model) => patch(draft.id, { model })}
                          />
                        </div>
                        <div className="flex shrink-0 items-center">
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={pending || index === 0}
                            aria-label={t(`${ROUTES}.moveUp`, { name: label })}
                            title={t(`${ROUTES}.moveUp`, { name: label })}
                            onClick={() => move(index, -1)}
                          >
                            <ArrowUp aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={pending || index === drafts.length - 1}
                            aria-label={t(`${ROUTES}.moveDown`, {
                              name: label,
                            })}
                            title={t(`${ROUTES}.moveDown`, { name: label })}
                            onClick={() => move(index, 1)}
                          >
                            <ArrowDown aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={pending}
                            aria-label={t(`${ROUTES}.remove`, { name: label })}
                            title={t(`${ROUTES}.remove`, { name: label })}
                            onClick={() =>
                              change(
                                drafts.filter((item) => item.id !== draft.id),
                              )
                            }
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      {problem ? (
                        <p role="alert" className="pl-7 text-xs text-danger-fg">
                          {t(`${ROUTES}.problems.${problem}`)}
                        </p>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            )}

            <div className="flex flex-wrap items-center gap-space-sm">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending || full}
                leftIcon={<Plus className="size-icon-sm" aria-hidden="true" />}
                onClick={() => add()}
              >
                {t(`${ROUTES}.add`)}
              </Button>
              {PRESETS.filter(
                (preset) =>
                  !drafts.some(
                    (draft) => draft.pattern.trim().toLowerCase() === preset,
                  ),
              ).map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="font-mono"
                  disabled={pending || full}
                  onClick={() => add(preset)}
                >
                  {t(`${ROUTES}.addPreset`, { pattern: preset })}
                </Button>
              ))}
              {full ? (
                <span className="text-xs text-fg-subtle">
                  {t(`${ROUTES}.full`, { count: MAX_MODEL_ROUTES })}
                </span>
              ) : null}
            </div>
            <p className="text-xs text-fg-subtle">{t(`${ROUTES}.hint`)}</p>

            <div className="space-y-space-xs rounded-radius-lg border border-line-subtle p-space-md">
              <Label htmlFor="gateway-route-probe">
                {t(`${ROUTES}.probe`)}
              </Label>
              <Input
                id="gateway-route-probe"
                className="font-mono"
                placeholder={t(`${ROUTES}.probePlaceholder`)}
                value={probe}
                maxLength={128}
                onChange={(event) => setProbe(event.target.value)}
              />
              <p
                className="min-h-5 text-sm text-fg-muted"
                aria-live="polite"
                data-testid="route-answer"
              >
                {answer?.kind === 'model'
                  ? t(`${ROUTES}.answers.model`, { name })
                  : answer?.kind === 'route'
                    ? t(`${ROUTES}.answers.route`, {
                        model: answer.model || t(`${PREFIX}.common.empty`),
                        pattern: answer.pattern,
                      })
                    : answer
                      ? t(`${ROUTES}.answers.none`)
                      : t(`${ROUTES}.probeHint`)}
              </p>
            </div>

            {errorKey ? (
              <p role="alert" className="text-sm text-danger-fg">
                {t(errorKey)}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={pending}>
              {t(`${PREFIX}.common.save`)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

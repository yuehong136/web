import { useEffect, useId, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowRight, FileCheck2, PackageOpen } from 'lucide-react'
import { type AcceptedSkillOperation } from '@/api/skill-types'
import {
  choosePackage,
  skillImports,
  type ImportInput,
} from '@/api/skill-import'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { useSkillAction } from '@/hooks/use-skill-request'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { SkillError } from './skill-shared'
import { Choices, SourceFields } from './import-source'
import {
  defaults,
  issue,
  issueField,
  prepare,
  useImports,
  type Fields,
  type Receipt,
} from './import-model'
import { RegistryReceipt } from './import-registry'
import { ImportDetails } from './import-record'
import './skill-import.css'

interface Props {
  space: string
  spaceName: string
  onClose: () => void
  onAccepted: (operation: AcceptedSkillOperation) => void
}

export function SkillImport({ space, spaceName, onClose, onAccepted }: Props) {
  const { t } = useTranslation()
  const tx = useImports()
  const scope = useId()
  const [fields, setFields] = useState(defaults)
  const [accepted, setAccepted] = useState('')
  const [onlyList, setOnlyList] = useState(false)
  const [receipt, setReceipt] = useState<Receipt>()
  const focus = useRef<HTMLInputElement>(null)
  const versionFocus = useRef<HTMLInputElement>(null)
  const [retryRoot, setRetryRoot] = useState<string>()
  const scroll = useRef<HTMLDivElement>(null)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const action = useSkillAction((operation) => {
    onAccepted(operation)
    onClose()
  })
  const lookup = useMutation({
    retry: false,
    gcTime: 0,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (target: {
      input?: ImportInput
      controller: AbortController
    }) => {
      const input = target.input ?? prepare(fields)
      if (!target.input && retryRoot) input.spec.root = retryRoot
      const result = await skillImports.preview(
        space,
        input,
        target.controller.signal,
      )
      return { input, result }
    },
    onSuccess: ({ input, result }, { controller }) => {
      if (controller.signal.aborted || active.current !== controller) return
      const pin = (result.review?.inspection.registry ?? result.rejected)
        ?.release
      setFields((prev) => ({
        ...prev,
        locator: input.spec.locator ?? prev.locator,
        commit: result.revision ?? prev.commit,
        release: pin ?? prev.release,
      }))
      setRetryRoot(undefined)
      setReceipt({
        input: pin
          ? { ...input, spec: { ...input.spec, release: pin } }
          : input,
        result,
      })
      setOnlyList(!result.review)
      requestAnimationFrame(() => {
        if (scroll.current) {
          scroll.current.scrollTop = 0
          scroll.current.focus({ preventScroll: true })
        }
      })
    },
  })
  const result = receipt?.result
  const review = !onlyList ? result?.review : null
  const busy = action.isPending || lookup.isPending
  const problem = action.error || lookup.error
  const reason = issue(problem, fields.kind)
  // Said next to the field that puts it right, while that field is there.
  const field = result ? undefined : issueField(problem, fields.kind)
  useEffect(() => {
    if (field)
      scroll.current
        ?.querySelector<HTMLElement>(
          'form [aria-invalid="true"], form [data-invalid="true"] [data-slot="dropzone"] > :not([inert]) button:enabled',
        )
        ?.focus()
  }, [field, problem])
  const canInstall =
    review && review.inspection.decision !== 'blocked' && !review.conflict
  const close = () => {
    if (action.isPending) return
    active.current?.abort()
    onClose()
  }
  const reset = () => {
    lookup.reset()
    action.reset()
    setAccepted('')
  }
  function edit(value: Fields) {
    reset()
    if (
      value.kind !== fields.kind ||
      value.commit !== fields.commit ||
      value.release !== fields.release ||
      value.locator !== fields.locator ||
      value.files !== fields.files
    )
      setRetryRoot(undefined)
    setFields(value)
  }
  function changeVersion() {
    if (busy) return
    reset()
    setRetryRoot(result?.selected ?? undefined)
    setReceipt(undefined)
    requestAnimationFrame(() => {
      versionFocus.current?.focus()
      versionFocus.current?.select()
    })
  }
  function back() {
    if (busy) return
    reset()
    if (review && result && result.choices.length > 1) setOnlyList(true)
    else setReceipt(undefined)
    requestAnimationFrame(() => scroll.current?.focus({ preventScroll: true }))
  }
  function preview(input?: ImportInput) {
    if (busy) return
    reset()
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    lookup.mutate({ controller, input })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        modal
        closeOnOverlayClick={false}
        showCloseButton={!action.isPending}
        size={review ? 'xl' : 'lg'}
        className="si-modal"
      >
        <DialogHeader className="si-head">
          <DialogTitle>
            <span className="si-name">
              {review ? (
                <FileCheck2 aria-hidden />
              ) : (
                <PackageOpen aria-hidden />
              )}
              {tx(
                result?.rejected
                  ? 'clawStopped'
                  : review
                    ? 'reviewTitle'
                    : 'title',
              )}
            </span>
          </DialogTitle>
          <DialogDescription>
            {result?.rejected
              ? tx('clawNotRead')
              : review
                ? tx('library', { name: spaceName })
                : tx('guide')}
          </DialogDescription>
        </DialogHeader>
        <div ref={scroll} tabIndex={-1} className="si-scroll" aria-busy={busy}>
          <form
            hidden={!!result}
            id={scope + '-source'}
            onSubmit={(e) => {
              e.preventDefault()
              preview()
            }}
          >
            <fieldset disabled={busy || !!result}>
              <SourceFields
                fields={fields}
                change={edit}
                focus={focus}
                versionFocus={versionFocus}
                problem={
                  field && reason ? { field, text: tx(reason) } : undefined
                }
              />
            </fieldset>
          </form>
          {!result ? null : result.rejected && result.repository ? (
            <div className="si-report">
              <RegistryReceipt
                evidence={result.rejected}
                repository={result.repository}
              />
            </div>
          ) : review ? (
            <ImportDetails data={review} />
          ) : (
            <fieldset disabled={busy}>
              <Choices
                preview={result}
                select={(root) => {
                  if (receipt)
                    preview(choosePackage(receipt.input, result, root))
                }}
              />
            </fieldset>
          )}
        </div>
        <footer className="si-controls">
          {problem && !field ? (
            reason ? (
              <p className="si-error" role="alert">
                {tx(reason)}
              </p>
            ) : (
              <SkillError error={problem} />
            )
          ) : review?.conflict ? (
            <p role="alert" className="si-error">
              {tx('conflict')}
            </p>
          ) : null}
          {lookup.isPending && <output>{tx('looking')}</output>}
          {review && canInstall && !problem && (
            <Label className="si-agree" htmlFor={scope + '-confirm'}>
              <Checkbox
                id={scope + '-confirm'}
                checked={accepted === review.receipt}
                disabled={busy}
                onCheckedChange={(v) =>
                  setAccepted(v === true ? review.receipt : '')
                }
              />
              <span>{tx('approve')}</span>
            </Label>
          )}
          <div className="si-actions">
            {result && !lookup.isPending ? (
              <Button
                variant="outline"
                type="button"
                disabled={busy}
                onClick={back}
              >
                <ArrowLeft aria-hidden />
                {review && result.choices.length > 1
                  ? tx('choose')
                  : tx('back')}
              </Button>
            ) : (
              <Button
                variant="outline"
                type="button"
                disabled={action.isPending}
                onClick={close}
              >
                {t('skills.cancel')}
              </Button>
            )}
            {!receipt ? (
              <Button
                key="preview"
                type="submit"
                form={scope + '-source'}
                loading={lookup.isPending}
                disabled={busy}
              >
                {tx('preview')}
                <ArrowRight aria-hidden />
              </Button>
            ) : review?.conflict && !lookup.isPending ? (
              <Button
                key="edit-version"
                type="button"
                onClick={(event) => {
                  event.preventDefault()
                  changeVersion()
                }}
              >
                {tx('editVersion')}
              </Button>
            ) : action.error || result?.rejected ? (
              <Button
                type="button"
                disabled={busy}
                onClick={() => preview(receipt.input)}
              >
                {tx('recheck')}
              </Button>
            ) : (
              review &&
              canInstall && (
                <Button
                  type="button"
                  loading={action.isPending}
                  disabled={busy || accepted !== review.receipt}
                  onClick={() => {
                    if (accepted !== review.receipt || busy) return
                    const key = action.requestKey('import/' + review.receipt)
                    action.mutate(() =>
                      skillImports.install(
                        space,
                        receipt.input,
                        receipt.result,
                        key,
                      ),
                    )
                  }}
                >
                  {tx(action.isPending ? 'installing' : 'install')}
                </Button>
              )
            )}
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  )
}

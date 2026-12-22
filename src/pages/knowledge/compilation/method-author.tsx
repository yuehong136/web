import { useEffect, useId, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  FileCheck2,
  FlaskConical,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import {
  compiledMethods,
  type MethodOrigin,
  type MethodChange,
  type CompiledDesk,
} from '@/api/compiled-methods'
import { compiledNode } from '@/api/skill-use-contract'
import {
  useMethodOptions,
  useMethodOwner,
  sourceChecks,
} from '@/components/skill-use/model'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { MethodProof } from './method-proof'
import { MethodRules } from './method-rules'
import { MethodExamples, MethodReview } from './method-examples'
import {
  useAuthorText,
  detail,
  fromRecord,
  issue,
  ready,
  type Form,
  type Step,
} from './method-model'
import './method-author.css'

interface Session {
  origin: MethodOrigin
  owner: string
  onClose: () => void
}

export function CreateMethod({ dataset, node }: MethodOrigin) {
  const tx = useAuthorText()
  const options = useMethodOptions()
  const [open, setOpen] = useState(false)
  const owner = useMethodOwner()
  if (
    !owner ||
    !compiledNode.safeParse(node).success ||
    options.isError ||
    !options.data?.knowledge
  )
    return null
  return (
    <>
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
        >
          <BookOpen />
          {tx('make')}
        </Button>
      </div>
      {open && (
        <Author
          key={owner + node}
          owner={owner}
          origin={{ dataset, node }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

export function LinkedMethod({ dataset }: { dataset: string }) {
  const [params, setParams] = useSearchParams()
  const owner = useMethodOwner()
  const node = compiledNode.safeParse(params.get('method'))
  if (!owner || !node.success) return null
  const version = params.get('version')
  const session = {
    owner,
    origin: { dataset, node: node.data },
    onClose: () => exit(true),
  }
  function exit(close: boolean) {
    const p = new URLSearchParams(params)
    if (close) p.delete('method')
    p.delete('version')
    setParams(p, { replace: true })
  }
  return version !== null ? (
    <MethodProof
      key={owner + node.data + version}
      {...session}
      expected={version}
      onManage={() => exit(false)}
    />
  ) : (
    <Author key={owner + node.data} {...session} />
  )
}

function Author({ origin, owner, onClose }: Session) {
  const scope = useId()
  const tx = useAuthorText()
  const client = useQueryClient()
  const key = ['compiled-method', owner, scope, origin]
  const desk = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => compiledMethods.get(origin, signal),
    retry: false,
    gcTime: 0,
    ...sourceChecks(true),
  })
  const [draft, setDraft] = useState<{
    head: string
    evidence: string
    source: string
    form: Form
  } | null>(null)
  const [page, setPage] = useState<Step>()
  const [confirmed, setConfirmed] = useState('')
  const [guard, setGuard] = useState<'withdraw' | 'discard' | 'refresh'>()
  const cancel = useRef<HTMLButtonElement>(null)
  const submit = useMutation({
    mutationKey: ['compiled-method', owner, scope],
    gcTime: 0,
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: (change: MethodChange) => compiledMethods.save(origin, change),
    onSuccess: async (data, change) => {
      await client.cancelQueries({ queryKey: key, exact: true })
      client.setQueryData(key, data)
      setDraft(null)
      setPage(
        change.action === 'rehearse' && !detail(data.trial)?.examples.passed
          ? 'test'
          : data.active || data.trial
            ? 'review'
            : 'plan',
      )
      setConfirmed('')
      setGuard(undefined)
      if (change.action !== 'rehearse')
        void client.invalidateQueries({ queryKey: ['method-use', owner] })
    },
    onError: () => {
      setGuard(undefined)
      setConfirmed('')
      void desk.refetch()
    },
  })
  const busy = submit.isPending
  const data = desk.isError ? undefined : desk.data
  const error = desk.error ?? submit.error
  const blocked = !!error && issue(error) === 'blocked'
  const active = detail(data?.active ?? null)
  const stored = data?.trial ?? data?.active
  const item = detail(stored ?? null)
  const evidence = [
    stored?.status,
    ...(item?.citations.map((c) => c.source.digest) ?? []),
  ].join('/')
  const changed =
    !!draft &&
    (draft.head !== data?.head ||
      draft.source !== data?.source.source ||
      draft.evidence !== evidence)
  const outdated = !!stored && stored.status !== 'current'
  const form = draft?.form ?? fromRecord(item)
  const step =
    page ??
    (!item
      ? 'plan'
      : outdated
        ? 'plan'
        : item.examples.passed
          ? 'review'
          : 'test')
  const proof = item && !draft && !outdated ? item : null
  const valid = ready(form)
  const permit = !!data?.trial && !!proof?.examples.passed && !changed
  const version = data?.active?.version
  const stale = !!error && issue(error) === 'mismatch'
  function change(form: Form) {
    if (!data) return
    setDraft({ head: data.head, source: data.source.source, form, evidence })
    setConfirmed('')
    submit.reset()
  }
  function reload() {
    setDraft(null)
    setPage(undefined)
    setConfirmed('')
    setGuard(undefined)
    submit.reset()
    void desk.refetch()
  }
  function refresh() {
    if (draft) setGuard('refresh')
    else reload()
  }
  function close() {
    if (!busy) {
      if (guard) setGuard(undefined)
      else if (draft && !blocked) setGuard('discard')
      else onClose()
    }
  }
  function decide() {
    if (guard === 'discard') onClose()
    else if (guard === 'refresh') reload()
    else if (guard === 'withdraw' && data?.active?.version_id && !draft)
      submit.mutate({
        action: 'withdraw',
        head: data.head,
        version_id: data.active.version_id,
      })
  }
  useEffect(() => {
    if (guard) cancel.current?.focus()
  }, [guard])
  const shown = data?.source.current && !blocked && !changed && !stale
  const tabs = [
    { name: 'plan', icon: BookOpen },
    { name: 'test', icon: FlaskConical },
    { name: 'review', icon: FileCheck2 },
  ] as const
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent
        modal
        size="2xl"
        closeOnOverlayClick={false}
        className="km-dialog"
      >
        <DialogHeader className="km-header">
          <DialogTitle>
            <span className="km-title">
              <LockKeyhole />
              {tx('title')}
            </span>
          </DialogTitle>
          <DialogDescription>{tx('sub')}</DialogDescription>
          {!blocked && data && <Status data={data} dirty={!!draft} />}
        </DialogHeader>
        {guard ? (
          <div className="km-prompt" role="alert">
            <p>
              {tx(
                guard === 'withdraw'
                  ? 'withdrawAsk'
                  : guard === 'refresh'
                    ? 'staleNote'
                    : 'nextEdit',
              )}
            </p>
            <div className="km-actions">
              <Button
                type="button"
                ref={cancel}
                variant="outline"
                disabled={busy}
                onClick={() => setGuard(undefined)}
              >
                {tx('stay')}
              </Button>
              <Button type="button" loading={busy} onClick={decide}>
                {tx(
                  guard === 'withdraw'
                    ? 'withdrawYes'
                    : guard === 'refresh'
                      ? 'retry'
                      : 'discard',
                )}
              </Button>
            </div>
          </div>
        ) : !shown || !data ? (
          <div className="km-prompt">
            <p role={desk.isPending ? undefined : 'alert'} aria-live="polite">
              {tx(
                desk.isPending
                  ? 'wait'
                  : blocked
                    ? 'blocked'
                    : changed || stale
                      ? 'staleNote'
                      : !data?.source.current && data
                        ? 'recompile'
                        : issue(error),
              )}
            </p>
            <div className="km-actions">
              {version && !draft && !blocked && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setGuard('withdraw')}
                >
                  {tx('withdraw', { v: version })}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={close}>
                {tx('close')}
              </Button>
              {!desk.isPending && (
                <Button type="button" onClick={refresh}>
                  {tx('retry')}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="km-tabs">
              {tabs.map(({ name, icon: Icon }) => (
                <Button
                  type="button"
                  key={name}
                  variant="ghost"
                  aria-pressed={name === step}
                  disabled={busy || (name === 'review' && !proof)}
                  onClick={() => setPage(name)}
                >
                  <Icon />
                  {tx(name)}
                </Button>
              ))}
            </div>
            {outdated && (
              <p className="km-warn km-band">
                {tx(item?.changed.length ? 'renew' : 'newer')}
              </p>
            )}
            {error && (
              <p role="alert" className="km-warn km-band">
                {tx(issue(error))}
              </p>
            )}
            <fieldset
              className="km-body"
              disabled={busy}
              key={step}
              aria-busy={busy}
            >
              {step === 'plan' ? (
                <MethodRules
                  {...{ form, change, item, origin, refresh }}
                  source={data.source}
                />
              ) : step === 'test' ? (
                <MethodExamples
                  {...{ form, change }}
                  item={proof}
                  source={data.source}
                />
              ) : proof ? (
                <MethodReview
                  item={proof}
                  active={active}
                  source={data.source}
                />
              ) : (
                <p className="km-note">{tx('empty')}</p>
              )}
            </fieldset>
            <footer className="km-footer">
              {step === 'review' && permit && proof && (
                <Label className="km-agree" htmlFor={scope + '-confirm'}>
                  <Checkbox
                    id={scope + '-confirm'}
                    checked={confirmed === data.head}
                    disabled={busy}
                    onCheckedChange={(v) => setConfirmed(v ? data.head : '')}
                  />
                  <span>{tx('agree')}</span>
                </Label>
              )}
              <div className="km-controls">
                <div aria-live="polite" className="km-hint">
                  {step === 'test' && !valid.success ? (
                    tx('missing', { n: valid.error.issues.length })
                  ) : step === 'test' && proof && !proof.examples.passed ? (
                    tx('fix')
                  ) : !draft && version ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      type="button"
                      onClick={() => setGuard('withdraw')}
                    >
                      <RotateCcw />
                      {tx('withdraw', { v: version })}
                    </Button>
                  ) : submit.isSuccess &&
                    submit.variables.action === 'withdraw' &&
                    !draft ? (
                    tx('withdrawn')
                  ) : null}
                </div>
                <div className="km-actions">
                  {step !== 'plan' && (
                    <Button
                      variant="outline"
                      type="button"
                      disabled={busy}
                      onClick={() => setPage('plan')}
                    >
                      {tx('toPlan')}
                    </Button>
                  )}
                  {step === 'plan' ? (
                    <Button type="button" onClick={() => setPage('test')}>
                      {tx('toTest')}
                      <ArrowRight />
                    </Button>
                  ) : step === 'test' ? (
                    proof?.examples.passed ? (
                      <Button type="button" onClick={() => setPage('review')}>
                        {tx('rulesNext')}
                        <ArrowRight />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        loading={busy}
                        disabled={!valid.success || desk.isFetching}
                        onClick={() => {
                          if (valid.success)
                            submit.mutate({
                              action: 'rehearse',
                              source: data.source.source,
                              head: data.head,
                              draft: valid.data,
                            })
                        }}
                      >
                        <FlaskConical />
                        {tx('try')}
                      </Button>
                    )
                  ) : permit && proof ? (
                    <Button
                      type="button"
                      loading={busy}
                      disabled={confirmed !== data.head || desk.isFetching}
                      onClick={() => {
                        if (confirmed === data.head)
                          submit.mutate({
                            action: 'publish',
                            head: data.head,
                            trial: proof.proof,
                            confirmed: true,
                          })
                      }}
                    >
                      <ShieldCheck />
                      {tx('publish', { v: data.edition + 1 })}
                    </Button>
                  ) : (
                    <Button type="button" onClick={close}>
                      {tx('close')}
                    </Button>
                  )}
                </div>
              </div>
            </footer>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
function Status({ data, dirty }: { data: CompiledDesk; dirty: boolean }) {
  const tx = useAuthorText()
  const v = data.active?.version
  return (
    <div aria-live="polite" className="km-status">
      <span dir="auto" title={data.source.label}>
        {data.source.label}
      </span>
      <code title={data.source.build}>
        {tx('batch')} · {data.source.build.slice(0, 8)}
      </code>
      <span>
        {v
          ? tx(data.active?.status === 'current' ? 'live' : 'revision', { v })
          : tx('fresh')}
      </span>
      {(dirty || data.trial) && <span>{tx(dirty ? 'draft' : 'trial')}</span>}
    </div>
  )
}

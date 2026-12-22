import { SKILL_ENTRY } from '@/api/skill-identifiers'
import { versionTag, exactBytes } from './format'
import type { ReactNode } from 'react'
import type { SkillCamera } from '@/api/creative-recipes'
import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  Layers,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from '@/components/ui/dialog'
import { skillUse } from '@/api/skill-use'
import {
  addressOf,
  methodKey,
  type MethodAddress,
  type MethodHost,
  type MethodOptions,
  type MethodPreview,
  type MethodRequest,
  type MethodUse,
} from '@/api/skill-use-contract'
import {
  methodIssue,
  selection,
  sourceChecks,
  skillName,
  useMethodOwner,
  useSkillText,
  type Choice,
  type UseLabel,
} from './model'
import { MethodSearchList } from './method-search'
import { MethodReadable } from './method-readable'
import './method.css'

export type MethodTarget = {
  address: MethodAddress
  initial?: MethodUse
  implicit?: boolean
}
export function fromUse(initial: MethodUse): MethodTarget {
  return { address: addressOf(initial.pin), initial }
}
type Props = {
  options: MethodOptions
  goal: string
  host: MethodHost
  uses: MethodUse[]
  initial?: MethodTarget
  onClose: () => void
  onApply: (choice: Choice) => void
  onProject?: (choice: Choice) => void
  frame?: (camera: SkillCamera) => ReactNode
  reason?: (preview: MethodPreview) => UseLabel | undefined
}
function References({
  preview,
  busy,
  files,
  change,
}: {
  preview: MethodPreview
  busy: boolean
  files: string[]
  change: (files: string[]) => void
}) {
  const tx = useSkillText(),
    id = useId()
  const all = preview.resources.filter((r) => r.readable)
  const other = preview.resources.filter(
    (r) => !r.readable && r.path !== SKILL_ENTRY,
  ).length
  return (
    <div className="mu-refs">
      {all.length > 0 && <strong>{tx('extra', { n: files.length })}</strong>}
      {all.map(({ path, size }, i) => {
        const active = files.includes(path)
        return (
          <Label htmlFor={id + i} key={path} className="mu-file">
            <Checkbox
              id={id + i}
              checked={active}
              disabled={busy || (!active && files.length >= 3)}
              onCheckedChange={(v) =>
                change(v ? [...files, path] : files.filter((f) => f !== path))
              }
            />
            <bdi>{path}</bdi>
            <small>{exactBytes(size)}</small>
          </Label>
        )
      })}
      {other > 0 && <small>{tx('hidden', { n: other })}</small>}
    </div>
  )
}
function Detail({
  options,
  uses,
  host,
  target,
  back,
  onApply,
  onProject,
  reason,
  frame,
}: Props & { target: MethodTarget; back: () => void }) {
  const tx = useSkillText(),
    owner = useMethodOwner(),
    id = useId()
  const head = useRef<HTMLDivElement>(null)
  useEffect(() => {
    head.current?.focus({ preventScroll: true })
  }, [])
  const { initial, address } = target
  const [request, setRequest] = useState<MethodRequest>(() => ({
    host,
    address,
    files: initial?.files ?? [],
    implicit: initial?.implicit ?? !!target.implicit,
    expected: initial?.pin,
  }))
  const knowledge = address.provider === 'knowledge'
  const pinned = useRef(request.expected)
  const q = useQuery({
    enabled: !!owner,
    queryKey: ['method-use', owner, id, request],
    queryFn: async ({ signal }) => {
      const preview = await skillUse.preview(
        knowledge ? { ...request, expected: pinned.current } : request,
        signal,
      )
      if (knowledge && !signal.aborted) pinned.current ??= preview.pin
      return preview
    },
    gcTime: 0,
    retry: false,
    ...sourceChecks(knowledge),
  })
  const p = q.isError ? undefined : q.data
  const active = uses.some((u) => methodKey(u.pin) === methodKey(address))
  const blocked = !options.activation
    ? 'blocked'
    : !active && uses.length >= 4
      ? 'limit'
      : p
        ? reason?.(p)
        : undefined
  const selected = p ? selection(p, request.implicit) : null
  async function confirm(apply: (choice: Choice) => void) {
    if (!selected || blocked || q.isFetching) return
    if (knowledge) {
      const check = await q.refetch({ cancelRefetch: false })
      if (
        !head.current?.isConnected ||
        !check.isSuccess ||
        check.data.pin.version_id !== selected.use.pin.version_id ||
        check.data.pin.digest !== selected.use.pin.digest
      )
        return
    }
    apply(selected)
  }
  return (
    <div className="mu-detail">
      <div className="mu-description" tabIndex={-1} ref={head}>
        <div className="mu-back">
          <Button type="button" size="sm" variant="ghost" onClick={back}>
            <ArrowLeft />
            {tx('back')}
          </Button>
        </div>
        {q.isPending && <output>{tx('busy')}</output>}
        {q.isError && (
          <div role="alert" className="mu-note">
            <strong>{tx(methodIssue(q.error))}</strong>
            {request.files.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRequest({ ...request, files: [] })}
              >
                {tx('clear')}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void q.refetch()}
            >
              {tx('retry')}
            </Button>
          </div>
        )}
        {p && (
          <>
            <div className="mu-byline">
              <span>{tx(p.pin.provider)}</span>
              <span>{versionTag(p.pin.version)}</span>
              <code title={p.pin.digest}>#{p.pin.digest.slice(0, 10)}</code>
            </div>
            <h3 dir="auto">{skillName(tx, p.pin, p.name)}</h3>
            {p.compiled_node && (
              <Button asChild variant="link" size="sm">
                <a
                  href={`/knowledge/${p.pin.space_id}/compilation?method=${p.compiled_node}&version=${p.pin.version_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <BookOpen />
                  {tx('evidence')}
                  <ArrowUpRight />
                </a>
              </Button>
            )}
            {p.description && !p.can_render && (
              <p dir="auto">{p.description}</p>
            )}
            <div className="mu-security">
              <ShieldCheck aria-hidden />
              <span>
                {tx(p.can_render ? 'local' : 'noExec')}
                {!p.automatic ? ' · ' + tx('onlyManual') : ''}
              </span>
            </div>
            {!p.can_render && (
              <References
                preview={p}
                busy={q.isFetching}
                files={request.files}
                change={(files) =>
                  setRequest({ ...request, expected: p.pin, files })
                }
              />
            )}
            <MethodReadable value={p.context} frame={frame} />
          </>
        )}
      </div>
      <div className="mu-action">
        {blocked && (
          <output className="text-xs text-fg-muted">{tx(blocked)}</output>
        )}
        {onProject && options.studio && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!selected || !!blocked || q.isFetching}
            onClick={() => void confirm(onProject)}
          >
            <Layers />
            {tx('project')}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          disabled={!selected || !!blocked || q.isFetching}
          onClick={() => void confirm(onApply)}
        >
          {active ? <Check /> : <ArrowUpRight />}
          {tx(active ? 'apply' : 'attach')}
        </Button>
      </div>
    </div>
  )
}
export function MethodPicker(props: Props) {
  const { host, options, goal, uses, onClose } = props
  const tx = useSkillText()
  const [target, setTarget] = useState<MethodTarget | null>(
    props.initial ?? null,
  )
  const active = target ? methodKey(target.address) : ''
  const previous = useRef<HTMLElement | null>(null)
  const back = () => {
    setTarget(null)
    requestAnimationFrame(() => previous.current?.focus())
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
    >
      <DialogContent modal size="xl" className="mu-dialog">
        <DialogHeader>
          <DialogTitle>
            <span className="mu-headline">
              <BookOpen aria-hidden />
              {tx('title')}
            </span>
          </DialogTitle>
          <DialogDescription>{tx('subtitle')}</DialogDescription>
        </DialogHeader>
        <div className="mu-panes" data-focus={target ? 'detail' : 'list'}>
          <MethodSearchList
            host={host}
            options={options}
            goal={goal}
            uses={uses}
            active={active}
            choose={(item, implicit) => {
              if (document.activeElement instanceof HTMLElement)
                previous.current = document.activeElement
              const initial = uses.find(
                (u) => item && methodKey(u.pin) === methodKey(item.address),
              )
              setTarget(
                item ? { address: item.address, initial, implicit } : null,
              )
            }}
          />
          {target ? (
            <Detail key={active} {...props} target={target} back={back} />
          ) : (
            <div className="mu-cue">
              <Layers aria-hidden />
              <strong>{tx('pick')}</strong>
              <p>{tx('explain')}</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

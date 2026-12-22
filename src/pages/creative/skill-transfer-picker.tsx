import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowUpRight,
  Clapperboard,
  Lock,
  TriangleAlert,
  Type,
} from 'lucide-react'
import { creative } from '@/api/creative'
import { studioSkills } from '@/api/creative-skills'
import type { SkillCard } from '@/api/creative-recipes'
import type { Snapshot } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { keyOf, Problem, useText } from './common'
import { numberTag } from './direction'
import { Poster, useVisible } from './media'
import { ProjectChoices } from './project-choices'
import { useSession } from './session'
import { transferLink, trialTargets } from './skill-transfer'
import { skillKeys } from './use-skills'

type Destination = { pid: string; bid: string }
type Item = ReturnType<typeof trialTargets>[number]

function Option({
  item,
  data,
  card,
}: {
  item: Item
  data: Snapshot
  card: SkillCard
}) {
  const tx = useText()
  const { owner } = useSession()
  const { ref, visible } = useVisible<HTMLSpanElement>()
  const { source, plan, range } = item
  const length = range.end - range.start
  const { asset } = source
  const double = source.clip && asset?.origin.action === 'camera'
  const title = numberTag(source.number) + ' · ' + source.name
  const row = (
    <>
      <span className="mu-project-cover" ref={ref}>
        {asset && visible ? (
          <Poster space={{ pid: data.project.id, owner }} asset={asset} />
        ) : source.clip ? (
          <Clapperboard />
        ) : (
          <Type />
        )}
      </span>
      <span>
        <strong dir="auto" className="line-clamp-2">
          {title}
        </strong>
        {source.clip && (
          <small>
            {tx('skDuration', {
              frames: source.length,
              secs: Number((source.length / 24).toFixed(2)),
            })}
          </small>
        )}
        {plan.error ? (
          <small>{tx(plan.error)}</small>
        ) : source.clip ? (
          <>
            <bdi>{plan.keys.map((k) => k.at).join(' → ')}</bdi>
            {source.length > length && (
              <small>{tx('xpFirstRange', { n: length })}</small>
            )}
            {double && (
              <small className="xp-overlay">
                <TriangleAlert aria-hidden />
                {tx('xpExtraMotion')}
              </small>
            )}
          </>
        ) : (
          <bdi dir="auto" className="line-clamp-2">
            {plan.caption}
          </bdi>
        )}
      </span>
    </>
  )
  return (
    <li>
      {plan.error ? (
        <div className="mu-project xp-destination" aria-disabled="true">
          {row}
          {source.locked ? <Lock /> : <TriangleAlert />}
        </div>
      ) : (
        <a
          href={transferLink(data, card, source.id)}
          rel="noopener noreferrer"
          target="_blank"
          className="mu-project xp-destination"
          title={tx('xpPick', { name: title })}
        >
          {row}
          <ArrowUpRight aria-label={tx('xpInNew')} />
        </a>
      )}
    </li>
  )
}

function Targets({ to, card }: { to: Destination; card: SkillCard }) {
  const tx = useText()
  const { owner, caps } = useSession()
  const [filter, change] = useState('')
  const project = useQuery({
    queryKey: keyOf(owner, to.pid, to.bid),
    queryFn: ({ signal }) => creative.open(to.pid, to.bid, signal),
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    structuralSharing: false,
  })
  const skill = useQuery({
    queryKey: [...skillKeys.root(owner), 'transfer', card.series_id, card.id],
    queryFn: ({ signal }) =>
      studioSkills.transferable(card.series_id, card.id, signal),
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    gcTime: 0,
  })
  const data = project.data
  const valid = skill.data
  const items = useMemo(
    () => (data && valid ? trialTargets(data, caps, valid) : []),
    [data, caps, valid],
  )
  if (project.error || skill.error)
    return (
      <Problem reason={project.error || skill.error}>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void project.refetch()
            void skill.refetch()
          }}
        >
          {tx('retry')}
        </Button>
      </Problem>
    )
  if (
    !data ||
    !valid ||
    !project.isFetchedAfterMount ||
    !skill.isFetchedAfterMount
  )
    return <output>{tx('loading')}</output>
  const { revision: r, project: p } = data
  const branch = data.branches.find((v) => v.id === to.bid)
  const doc = r.document
  const format =
    valid.package.recipe.tool === 'camera/1' ? doc.format : doc.board.format
  const query = items.length > 6 ? filter.trim().toLocaleLowerCase() : ''
  const shown = query
    ? items.filter(({ source }) =>
        (numberTag(source.number) + ' ' + source.name)
          .toLocaleLowerCase()
          .includes(query),
      )
    : items
  return (
    <div className="mu-trial-stack">
      <div className="xp-pack-title">
        <strong dir="auto">
          {tx('xpDestination', { name: p.title, n: r.number })}
        </strong>
        <small>
          {branch?.title} · {caps.formats[format].join(' × ')}
        </small>
      </div>
      {items.length > 6 && (
        <Input
          type="search"
          aria-label={tx('xpSearchTargets')}
          placeholder={tx('xpSearchTargets')}
          value={filter}
          onChange={(e) => change(e.target.value)}
        />
      )}
      {!shown.length ? (
        <output>
          {tx(items.length ? 'xpNoTarget' : 'transfer_unavailable')}
        </output>
      ) : (
        <ul className="mu-trial-stack">
          {shown.map((item) => (
            <Option key={item.source.id} data={data} card={valid} item={item} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function TransferPicker({
  card,
  close,
}: {
  card: SkillCard
  close: () => void
}) {
  const [to, pick] = useState<Destination>()
  const { owner, data } = useSession()
  const tx = useText()
  const camera = card.package.recipe.tool === 'camera/1'
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent size="lg" className="mu-quick">
        <DialogHeader>
          <DialogTitle>
            {tx(to ? (camera ? 'xpTargetShot' : 'xpTargetTitle') : 'xpChoose')}
          </DialogTitle>
          <DialogDescription>
            <bdi>{card.package.title}</bdi> · {tx('xpSend', { n: card.number })}
          </DialogDescription>
        </DialogHeader>
        {to ? (
          <DialogBody>
            <Targets card={card} to={to} />
          </DialogBody>
        ) : (
          <ProjectChoices
            owner={owner}
            scope={camera ? 'story' : 'board'}
            select={pick}
            include={({ branch }) =>
              branch.id !== data.revision.branch_id &&
              (!camera || branch.clips > 0)
            }
            empty={<output>{tx('xpEmptyBranch')}</output>}
          />
        )}
        <DialogFooter>
          {to && (
            <Button variant="outline" onClick={() => pick(undefined)}>
              <ArrowLeft />
              {tx('xpRevisit')}
            </Button>
          )}
          <Button variant="outline" onClick={close}>
            {tx('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

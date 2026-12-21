import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Clapperboard, Film } from 'lucide-react'
import { useAuthStore } from '@/stores/auth'
import { creative } from '@/api/creative'
import { ROUTES } from '@/constants'
import { getCurrentLanguage, ensureLocaleLoaded } from '@/locales/i18n'
import {
  Dialog,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  DialogContent,
  DialogBody,
} from '@/components/ui/dialog'
import { useSkillText, type Choice } from '@/components/skill-use/model'
import { ChoiceRow } from '@/components/skill-use/choice-row'
import { useProjectIndex } from './recent'
import { dateTime, Problem } from './common'
import { TrialDraft } from './trial-draft'
import { TrialResult } from './trial-result'
import type { Origin } from './trial-model'
import './quick-trial.css'

type Branch = Pick<Origin, 'bid' | 'pid'>
type Props = {
  close: () => void
  choices: Choice[]
  goal: string
  initial?: Origin
  remember?: (origin: Origin) => () => void
}
function Projects({
  owner,
  select,
  choices,
}: {
  owner: string
  select: (b: Branch) => void
  choices: Choice[]
}) {
  const projects = useProjectIndex(owner)
  const tx = useSkillText()
  return (
    <DialogBody>
      <div className="mu-trial-stack">
        <ChoiceRow
          uses={choices.map((c) => c.use)}
          names={choices.map((c) => c.name)}
        />
        <Problem reason={projects.error} />
        {projects.isPending && <output>{tx('busy')}</output>}
        {projects.data?.length === 0 && (
          <a href={ROUTES.CREATIVE} className="text-accent-fg underline">
            {tx('emptyProjects')}
          </a>
        )}
        {projects.data?.flatMap((p) =>
          p.branches.map((b) => (
            <button
              className="mu-project"
              type="button"
              key={b.id}
              onClick={() => select({ pid: p.id, bid: b.id })}
            >
              <Film aria-hidden />
              <span>
                <strong dir="auto">{p.title}</strong>
                {b.head_label &&
                  b.head_label !== p.title &&
                  b.head_label !== b.title && (
                    <bdi className="line-clamp-2" title={b.head_label}>
                      {b.head_label}
                    </bdi>
                  )}
                <small>
                  <bdi>{b.title}</bdi> · {tx('revision', { n: b.head })} ·{' '}
                  {tx('clipCount', { n: b.clips })} ·{' '}
                  <time dateTime={b.updated_at}>{dateTime(b.updated_at)}</time>
                </small>
              </span>
              <ChevronRight aria-hidden />
            </button>
          )),
        )}
      </div>
    </DialogBody>
  )
}

export function QuickTrial({ close, choices, goal, initial, remember }: Props) {
  const tx = useSkillText()
  const [origin, set] = useState(initial)
  const [branch, select] = useState<Branch>()
  const [busy, lock] = useState(false)
  const owner = useAuthStore((s) =>
    [s.tenant?.id ?? s.user?.tenant_id, s.user?.id].join('/'),
  )
  const locale = getCurrentLanguage()
  const words = useQuery({
    queryKey: ['trial-locale', locale],
    queryFn: async () => {
      await ensureLocaleLoaded(locale, ['creative'])
      return true
    },
    staleTime: Infinity,
  })
  const caps = useQuery({
    enabled: !origin,
    queryKey: ['creative', owner, 'capabilities'],
    queryFn: ({ signal }) => creative.capabilities(signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: 'always',
  })
  const allowed = caps.data?.enabled && caps.data.director && caps.data.media
  const quit = () => {
    if (!busy) close()
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) quit()
      }}
    >
      <DialogContent
        modal
        size="xl"
        className="mu-quick max-w-[42rem]"
        showCloseButton={!busy}
        closeOnOverlayClick={!busy}
      >
        <DialogHeader>
          <DialogTitle>
            <span className="mu-headline">
              <Clapperboard aria-hidden />
              {tx(origin ? 'task' : branch ? 'chooseTargets' : 'selectProject')}
            </span>
          </DialogTitle>
          <DialogDescription>
            {tx(origin ? 'requestBound' : branch ? 'bound' : 'storyOnly')}
          </DialogDescription>
        </DialogHeader>
        {words.error ? (
          <DialogBody>{tx('failed')}</DialogBody>
        ) : !words.data ? (
          <DialogBody>{tx('busy')}</DialogBody>
        ) : origin ? (
          <TrialResult origin={origin} owner={owner} close={quit} />
        ) : caps.error ? (
          <DialogBody>
            <Problem reason={caps.error} />
          </DialogBody>
        ) : !caps.data ? (
          <DialogBody>{tx('busy')}</DialogBody>
        ) : !allowed || !caps.data.enabled ? (
          <DialogBody>{tx('gone')}</DialogBody>
        ) : branch ? (
          <TrialDraft
            key={branch.bid}
            space={{ owner, pid: branch.pid }}
            bid={branch.bid}
            caps={caps.data}
            choices={choices}
            goal={goal}
            lock={lock}
            back={() => select(undefined)}
            complete={set}
            remember={remember}
          />
        ) : (
          <Projects owner={owner} choices={choices} select={select} />
        )}
      </DialogContent>
    </Dialog>
  )
}

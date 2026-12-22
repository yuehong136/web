import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clapperboard } from 'lucide-react'
import { useAuthStore } from '@/stores/auth'
import { creative } from '@/api/creative'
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
import { ProjectChoices } from './project-choices'
import { Problem } from './common'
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
        size="lg"
        className="mu-quick"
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
          <ProjectChoices owner={owner} select={select} scope="story">
            <ChoiceRow
              uses={choices.map((c) => c.use)}
              names={choices.map((c) => c.name)}
            />
          </ProjectChoices>
        )}
      </DialogContent>
    </Dialog>
  )
}

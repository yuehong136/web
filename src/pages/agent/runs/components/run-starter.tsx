import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AppScene,
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { ChatComposer } from '@/components/chat/chat-composer'
import { useRunCommand, useRunRelease } from '@/hooks/use-run-request'
import { useRunTarget } from '@/hooks/use-run-target'
import type { TargetView } from '@/lib/runs/contract.generated'
import { runClient } from '@/lib/runs/client'
import type { Delivered } from '@/lib/runs/command'
import { releaseLabels } from '../release-labels'
import { isNotServed, unavailableKey } from '../run-copy'
import { CommandNotice } from './command-notice'

/** The protocol's limit for one message. */
const MAX_TEXT = 16_384

function Unavailable({ target }: { target: TargetView }) {
  const { t } = useTranslation()
  const { agent_id, component_id, reason, revision } = target
  const release = useRunRelease(agent_id, component_id ? revision : null)
  return (
    <PageEmptyState
      scene={AppScene.WORKSPACE}
      title={t('runs.unavailable.title')}
      description={t(unavailableKey(reason), {
        name: component_id
          ? releaseLabels(release.data).node(component_id)
          : '',
      })}
    />
  )
}

interface RunStarterProps {
  agentId: string
  agentName: string
  onStarted: (delivered: Delivered) => void
}

/** Writes and starts one new run. */
export function RunStarter({ agentId, agentName, onStarted }: RunStarterProps) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const target = useRunTarget(agentId)
  const command = useRunCommand(agentId, onStarted)
  const locked = command.pending || command.unconfirmed

  if (target.isPending) return <PageLoadingState scene={AppScene.WORKSPACE} />
  if (target.isError)
    return isNotServed(target.error) ? (
      <PageEmptyState
        scene={AppScene.WORKSPACE}
        title={t('runs.unavailable.title')}
        description={t('runs.unavailable.notServed')}
      />
    ) : (
      <PageErrorState
        scene={AppScene.WORKSPACE}
        title={t('runs.unavailable.failed')}
        onRetry={() => void target.refetch()}
      />
    )
  const { available, revision } = target.data
  if (!available || !revision) return <Unavailable target={target.data} />

  const tooLong = [...text].length > MAX_TEXT
  const start = () => command.send(runClient.createRun(agentId, revision, text))
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-space-base px-space-lg py-space-2xl">
      <header className="text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-balance text-fg">
          {agentName}
        </h2>
        <p className="mx-auto mt-space-sm max-w-xl text-sm leading-relaxed text-fg-muted">
          {t('runs.description')}
        </p>
      </header>
      <ChatComposer
        value={text}
        onChange={setText}
        onSubmit={start}
        placeholder={t('runs.start.placeholder')}
        disabled={locked}
        state={tooLong ? { kind: 'blocked' } : { kind: 'ready' }}
        labels={{
          submit: t(
            command.pending ? 'runs.start.starting' : 'runs.start.submit',
          ),
        }}
        autoSize={{ minRows: 3, maxRows: 12 }}
        slots={{ hint: false }}
      />
      {tooLong ? (
        <p role="alert" className="text-sm text-danger-fg">
          {t('runs.start.tooLong', { max: MAX_TEXT })}
        </p>
      ) : null}
      <CommandNotice {...command} />
    </div>
  )
}

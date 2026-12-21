import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, History } from 'lucide-react'
import { APIError } from '@/api/client'
import type { SkillStamp } from '@/api/creative-recipes'
import { studioSkills } from '@/api/creative-skills'
import { Button } from '@/components/ui/button'
import { useText } from './common'
import { makeEdition, stampedLabel } from './skill-model'
import { useTake, useSetup } from './shoot-store'
import { useSession } from './session'
import { skillKeys } from './use-skills'

export function SkillOrigin({
  stamp,
  busy,
}: {
  stamp: SkillStamp
  busy: boolean
}) {
  const { store, caps, owner } = useSession()
  const draft = useTake()
  const editing = useSetup((s) => !!s.skillEdit)
  const tx = useText()
  const title = tx('skRun', {
    name: stamp.title ?? tx(stampedLabel(stamp)),
    version: stamp.number,
  })
  const lookup = useQuery({
    queryKey: [...skillKeys.root(owner), 'source', stamp.series_id, stamp.id],
    queryFn: ({ signal }) => studioSkills.source(stamp, signal),
    enabled: false,
    gcTime: 0,
    retry: false,
  })
  if (!caps.skills || editing) return <small>{title}</small>
  async function open() {
    const result = stamp.series_id ? await lookup.refetch() : null
    const s = draft.getState()
    if (result && (result.isError || !result.data)) return
    if (!s.history || s.skillEdit || !store.getState().directing) return
    const trace = result?.data
    // A URL or a receipt is never authority to run a skill. The runner
    // starts on the current shot without replaying the old prompt or grant.
    draft.setState({
      history: false,
      playing: false,
      preview: null,
      skillChoice: trace ? undefined : stamp.id,
      skillTrace: trace?.selected.mine ? trace : undefined,
      skillEdit:
        trace && !trace.selected.mine
          ? makeEdition(trace.selected.package)
          : undefined,
    })
    s.seek(s.range.start)
    store.setState({ crafting: true })
  }
  const unavailable =
    lookup.error instanceof APIError && [403, 404].includes(lookup.error.status)
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="cs-skill-origin"
        aria-label={tx('skFromReceipt', { name: title })}
        disabled={busy || lookup.isFetching}
        loading={lookup.isFetching}
        onClick={() => void open()}
      >
        <History />
        <span>{title}</span>
        <ArrowUpRight />
      </Button>
      {!!lookup.error && (
        <small role="alert">
          {tx(unavailable ? 'skOriginGone' : 'skReadAgain')}
        </small>
      )}
    </>
  )
}

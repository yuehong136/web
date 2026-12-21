import { useState, useId } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { AlertCircle, Sparkles } from 'lucide-react'
import {
  briefs,
  type BriefQuote,
  type BriefSelection,
  type BriefReceipt,
} from '@/api/creative-brief'
import type { Feedback, Room } from '@/api/creative-reviews'
import { teamKeys, type Scope } from '@/api/creative-team'
import { newId } from '@/api/creative'
import { sceneRuns } from '@/api/creative-runs'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { getCurrentLanguage } from '@/locales/i18n'
import { Problem, useText } from './common'
import { money } from './direction'
import { stamp } from './screening-model'

type Props = {
  scope: Scope
  room: Room
  selected: Feedback[]
  locked: (v: boolean) => void
  receive: (item: BriefReceipt) => void
  sync: () => void
}
function Authorize({
  offer,
  scope,
  room,
  receive,
  locked,
  sync,
}: Props & { offer: BriefQuote }) {
  const id = useId()
  const tx = useText()
  const [repeat, agree] = useState(false)
  const [accept, allow] = useState(false)
  const [key] = useState(newId)
  const unknown = offer.estimate_micros === null
  const active =
    offer.previous_state === 'running' || offer.previous_state === 'queued'
  const send = useMutation({
    mutationFn: () => briefs.start(scope, room, offer, key),
    retry: false,
    gcTime: 0,
    onMutate: () => locked(true),
    onSuccess: receive,
    onSettled: () => {
      locked(false)
      sync()
    },
  })
  const blocked =
    send.isPending ||
    active ||
    (!!offer.previous && !repeat) ||
    (unknown && !accept) ||
    offer.serial !== room.serial
  return (
    <footer className="bf-confirm">
      <div className="bf-row">
        <strong>
          {unknown
            ? tx('costNotSet')
            : tx('runEstimate', {
                amount: money('USD', offer.estimate_micros)!,
              })}
        </strong>
        <small>{offer.model}</small>
      </div>
      <small>{tx('bfCostNote', { n: offer.max_output })}</small>
      {offer.previous_state && (
        <p>{tx('bfEarlier', { state: tx(offer.previous_state) })}</p>
      )}
      {offer.previous && !active && (
        <Label className="bf-line" htmlFor={id + '-again'}>
          <Checkbox
            id={id + '-again'}
            checked={repeat}
            disabled={send.isPending}
            onCheckedChange={agree}
          />
          {tx('runAcceptRepeat')}
        </Label>
      )}
      {unknown && (
        <Label className="bf-line" htmlFor={id + '-unknown'}>
          <Checkbox
            id={id + '-unknown'}
            checked={accept}
            disabled={send.isPending}
            onCheckedChange={allow}
          />
          {tx('bfCostsUnknown')}
        </Label>
      )}
      {send.error && (
        <Problem reason={send.error}>
          <small>{tx('bfRequestCheck')}</small>
        </Problem>
      )}
      <Button
        size="sm"
        disabled={blocked}
        loading={send.isPending}
        onClick={() => send.mutate()}
      >
        <Sparkles />
        {tx('bfCall')}
      </Button>
    </footer>
  )
}
export function QuoteView(props: Props & { busy: boolean }) {
  const { selected, scope, room, busy } = props
  const tx = useText()
  const id = useId()
  const models = useQuery({
    queryKey: ['creative', scope.owner, 'handoff-models'],
    queryFn: ({ signal }) => sceneRuns.models(signal),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const [choice, select] = useState('')
  const options = (models.data ?? []).filter((m) => m.modes.includes('script'))
  const mid = options.find((m) => m.id === choice)?.id ?? options[0]?.id
  const selection: BriefSelection = {
    model_id: mid,
    serial: room.serial,
    language: getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
    notes: selected.map((n) => n.id),
  }
  const offer = useQuery({
    queryKey: [...teamKeys.detail(scope, room.id), 'brief-quote', selection],
    queryFn: ({ signal }) => briefs.quote(scope, room, selection, signal),
    enabled: !!mid && !!selected.length,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  return (
    <div className="bf-scroll">
      <div className="bf-quote">
        <strong>{tx('bfPrepare')}</strong>
        <p>{tx('bfScope', { n: selected.length })}</p>
        <small>{tx('bfExcluded')}</small>
        <ol>
          {selected.map((n) => (
            <li key={n.id}>
              <code>{room.kind === 'board' ? tx('board') : stamp(n)}</code>{' '}
              {n.body}
            </li>
          ))}
        </ol>
        <Problem reason={models.error ?? offer.error} />
        {models.isLoading ? (
          <output>{tx('loading')}</output>
        ) : !mid ? (
          <div className="bf-row">
            <AlertCircle />
            {tx('bfChooseModel')}
          </div>
        ) : (
          <>
            <Label htmlFor={id}>{tx('model')}</Label>
            <SelectWithSearch
              id={id}
              ariaLabel={tx('model')}
              disabled={busy}
              value={mid}
              onChange={(v) => v && select(v)}
              options={options.map((m) => ({
                value: m.id,
                label: [m.name, m.provider, m.instance].join(' · '),
              }))}
            />
          </>
        )}
        {offer.isFetching ? (
          <output>{tx('checkEdit')}</output>
        ) : (
          offer.data && (
            <Authorize {...props} offer={offer.data} key={offer.data.proof} />
          )
        )}
      </div>
    </div>
  )
}

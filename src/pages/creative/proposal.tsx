import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Film, Plus, X } from 'lucide-react'
import { newId } from '@/api/creative'
import type { Asset, Cut } from '@/api/creative-document'
import type { Card } from '@/api/creative-jobs'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import { useText, Tool } from './common'
import { Numeric } from './inspector'
import { Poster } from './media'
import { useDesk, useSession } from './session'
import {
  appendShots,
  check,
  FPS,
  indexCut,
  MAX_FRAMES,
  substitute,
  timecode,
  type Library,
} from './timeline'

type Entry = Card & { key: string; used: boolean }
const visual = (a: Asset) => a.kind !== 'audio'
const prepare = (c: Card): Entry => ({ ...c, key: newId(), used: true })
const empty = (title: string): Card => ({
  title,
  asset_id: null,
  scene: '',
  note: '',
  frames: FPS * 3,
})
const from = (asset: Asset) => ({
  ...empty(asset.name.slice(0, 120)),
  asset_id: asset.id,
  frames: asset.kind === 'video' ? asset.properties.frames : 3 * FPS,
})

export function buildProposal(
  doc: Cut,
  cards: Card[],
  library: Library,
  target: string | null,
  sound: boolean,
) {
  check(cards.length, 'invalid_plan')
  const items = cards.map((c) => {
    const asset = c.asset_id ? library.get(c.asset_id) : undefined
    check(!c.asset_id || asset, 'source_missing')
    check(
      !asset || asset.kind !== 'video' || asset.properties.frames >= c.frames,
      'source_too_short',
    )
    return { ...c, asset }
  })
  if (target) {
    const at = indexCut(doc, library).positions.get(target)
    const next = items[0].asset
    check(at && items.length === 1 && next, 'invalid_plan')
    check(next.id !== at.asset?.id, 'same_source')
    return substitute(doc, at, next)
  }
  return appendShots(doc, items, sound)
}

export function Arrange() {
  const tx = useText()
  const { data } = useSession()
  const [initial] = useState(() =>
    data.assets.filter(visual).reverse().slice(0, 24).map(from),
  )
  return (
    <div className="cs-form">
      <p className="cs-muted">{tx('manualHint')}</p>
      <Proposal
        initial={initial.length ? initial : [empty(tx('newCard', { n: 1 }))]}
      />
    </div>
  )
}

export function Proposal({
  initial,
  revision,
  target = null,
}: {
  initial: Card[]
  revision?: string
  target?: string | null
}) {
  const tx = useText()
  const space = useSession()
  const { store, library, data } = space
  const [entries, set] = useState(() => initial.map(prepare))
  const [expanded, expand] = useState(() =>
    !revision && entries.length === 1 && !entries[0].asset_id
      ? entries[0].key
      : '',
  )
  const [sound, includeSound] = useState(false)
  const chosen = entries.filter((e) => e.used)
  const stale = useDesk(
    (s) => !!revision && (s.base.id !== revision || s.base.document !== s.doc),
  )
  const options = data.assets.filter(visual)
  const hasAudio = chosen.some(
    (c) => library.get(c.asset_id ?? '')?.properties.sound,
  )
  const apply = () => {
    const desk = store.getState()
    if (stale || desk.trial) return
    if (desk.view === 'board') desk.setView('cut')
    store
      .getState()
      .audition(revision ? 'plan' : 'recipe', (doc) =>
        buildProposal(doc, chosen, library, target, sound),
      )
  }
  const patch = (key: string, change: Partial<Card & { used: boolean }>) =>
    set((old) => old.map((e) => (e.key === key ? { ...e, ...change } : e)))
  const shift = (i: number, delta: number) =>
    set((old) => {
      const next = [...old]
      next.splice(i + delta, 0, ...next.splice(i, 1))
      return next
    })
  const frames = chosen.reduce((sum, c) => sum + c.frames, 0)
  return (
    <div className="cs-form">
      {stale && <span className="cs-notice">{tx('oldPlan')}</span>}
      {entries.map((entry, i) => {
        const asset = library.get(entry.asset_id ?? '')
        const edit = (value: Partial<Card & { used: boolean }>) =>
          patch(entry.key, value)
        const n = i + 1
        const editing = !!target || expanded === entry.key
        return (
          <div
            className="cs-shot-entry"
            key={entry.key}
            data-muted={!entry.used}
          >
            <div className="cs-line">
              {!target && (
                <Checkbox
                  checked={entry.used}
                  aria-label={tx('selectCard', { n })}
                  onCheckedChange={(used) => edit({ used })}
                />
              )}
              <button
                type="button"
                className="cs-entry-head"
                disabled={!!target}
                aria-expanded={editing}
                aria-label={tx('adjustShot', {
                  n,
                  title: entry.title || tx('slate'),
                })}
                onClick={() => expand(editing ? '' : entry.key)}
              >
                <span className="cs-entry-poster">
                  {asset ? (
                    <Poster space={space} asset={asset} />
                  ) : (
                    <Film className="size-icon-sm" />
                  )}
                </span>
                <span className="cs-entry-text">
                  <strong className="truncate">
                    {entry.title || tx('slate')}
                  </strong>
                  <span className="cs-muted">
                    <code>
                      {String(n).padStart(2, '0')} ·{' '}
                      {timecode(entry.frames).slice(3)}
                    </code>
                    {!asset && ' · ' + tx('slate')}
                  </span>
                </span>
                {!target && <ChevronDown className="size-icon-sm" />}
              </button>
            </div>
            {!editing && entry.note && (
              <p className="line-clamp-2 text-fg-muted">{entry.note}</p>
            )}
            {!target && editing && (
              <div className="cs-line">
                <strong>{tx('shotDetails')}</strong>
                <div className="cs-tools">
                  <Tool
                    label={tx('moveEarlier')}
                    disabled={!i}
                    onClick={() => shift(i, -1)}
                  >
                    <ArrowUp />
                  </Tool>
                  <Tool
                    label={tx('moveLater')}
                    disabled={n === entries.length}
                    onClick={() => shift(i, 1)}
                  >
                    <ArrowDown />
                  </Tool>
                  {!revision && (
                    <Tool
                      label={tx('remove')}
                      disabled={entries.length === 1}
                      onClick={() => set(entries.filter((e) => e !== entry))}
                    >
                      <X />
                    </Tool>
                  )}
                </div>
              </div>
            )}
            {target ? (
              <>
                <strong>{asset?.name}</strong>
                <p>{entry.note}</p>
                <span className="cs-muted">{tx('feedbackOnly')}</span>
              </>
            ) : (
              editing && (
                <>
                  <Input
                    aria-label={tx('clipName')}
                    inputSize="sm"
                    value={entry.title}
                    maxLength={120}
                    onChange={(e) => edit({ title: e.target.value })}
                  />
                  <Select
                    value={entry.asset_id ?? 'slate'}
                    onValueChange={(id) => {
                      const a = library.get(id)
                      edit({
                        asset_id: a?.id ?? null,
                        frames:
                          a?.kind === 'video'
                            ? Math.min(entry.frames, a.properties.frames)
                            : entry.frames,
                      })
                    }}
                  >
                    <SelectTrigger aria-label={tx('itemSource', { n })}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="slate">{tx('slate')}</SelectItem>
                      {options.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="cs-fields">
                    <div>
                      <span className="cs-muted">{tx('scene')}</span>
                      <Input
                        inputSize="sm"
                        value={entry.scene}
                        aria-label={tx('scene')}
                        maxLength={64}
                        onChange={(e) => edit({ scene: e.target.value })}
                      />
                    </div>
                    <Numeric
                      label={tx('frameCount')}
                      value={entry.frames}
                      min={1}
                      max={
                        asset?.kind === 'video'
                          ? asset.properties.frames
                          : MAX_FRAMES
                      }
                      change={(frames) => edit({ frames })}
                    />
                  </div>
                  <Textarea
                    value={entry.note}
                    rows={2}
                    maxLength={1000}
                    aria-label={tx('notes')}
                    placeholder={tx('describe')}
                    onChange={(e) => edit({ note: e.target.value })}
                  />
                </>
              )
            )}
          </div>
        )
      })}
      {!target && entries.length < 24 && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const card = prepare(
              empty(tx('newCard', { n: entries.length + 1 })),
            )
            set([...entries, card])
            expand(card.key)
          }}
        >
          <Plus />
          {tx('emptyCard')}
        </Button>
      )}
      {!target && hasAudio && (
        <div className="cs-check">
          <Checkbox
            aria-label={tx('withAudio')}
            checked={sound}
            onCheckedChange={includeSound}
          />
          {tx('withAudio')}
        </div>
      )}
      <div className="cs-foot-action">
        {!!frames && (
          <div className="cs-duration-map" aria-hidden="true">
            {chosen.map((e) => {
              const media = library.get(e.asset_id ?? '')
              return (
                <span
                  key={e.key}
                  data-open={e.key === expanded}
                  style={{ flex: e.frames }}
                >
                  {media && <Poster space={space} asset={media} />}
                </span>
              )
            })}
          </div>
        )}
        <div className="cs-line">
          <span className="cs-muted">
            {tx('sourceCount', { n: chosen.length })}
          </span>
          <code>{timecode(frames)}</code>
        </div>
        <Button
          disabled={
            stale || !chosen.length || chosen.some((e) => !e.title.trim())
          }
          onClick={apply}
        >
          <Film />
          {tx(target ? 'swap' : 'previewPlan')}
        </Button>
      </div>
    </div>
  )
}

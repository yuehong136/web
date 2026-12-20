import { useDeferredValue, useId, useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Mic2, Search } from 'lucide-react'
import { TARGET_LIMIT as LIMIT } from '@/api/creative-runs'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { titleOf, type Target } from './scene-work'
import { ordinal, ScenePoster } from './scene-index'
import { secs } from './cue-strip'
import { cueTime, TICK } from './dialogue-clock'
import { Tool, useText } from './common'
import type { Block } from './scene-tree'

function PickTarget({
  row,
  checked,
  disabled,
  set,
}: {
  row: Target
  checked: boolean
  disabled: boolean
  set: (on: boolean) => void
}) {
  const tx = useText(),
    { block, shot, cue, id } = row
  const span = cue ? cue.end - cue.start : (block.end - block.start) * TICK
  const name = titleOf(row)
  const title = [
    block.episode?.title,
    tx('lineThis', { n: ordinal(shot.index) }),
    !cue && tx('unitShots', { n: block.items.length }),
    cue?.speaker,
    cue && cueTime(shot.start, cue),
    tx('lineDuration', { n: secs(span) }),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Label
      className="cs-run-pick"
      data-picked={checked}
      htmlFor={'target-' + id}
    >
      <Checkbox
        id={'target-' + id}
        aria-label={
          cue
            ? tx('runTargetCue', { n: shot.index + 1, text: name })
            : tx('runTargetScene', { name })
        }
        aria-describedby={'target-info-' + id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={set}
      />
      <ScenePoster item={shot} />
      <span>
        <strong>{name}</strong>
        <small id={'target-info-' + id}>
          {cue?.voice && <Mic2 />}
          {title}
        </small>
      </span>
    </Label>
  )
}

type Props = {
  options: Target[]
  targets: string[]
  block: Block
  speech: boolean
  change: (ids: string[]) => void
}
type Scope = 'scopeAll' | 'scopeBlock' | 'scopeEpisode' | 'targetUnvoiced'

function filterRows(
  options: Target[],
  block: Block,
  scope: Scope,
  needle: string,
  missing = false,
) {
  return options.filter((r) => {
    if (scope === 'scopeBlock' && r.block !== block) return false
    if (
      scope === 'scopeEpisode' &&
      (!block.episode || r.block.episode?.id !== block.episode.id)
    )
      return false
    if ((missing || scope === 'targetUnvoiced') && r.cue?.voice) return false
    if (!needle) return true
    const items = r.cue ? [r.shot] : r.block.items
    return [
      r.block.episode?.title,
      r.block.scene?.title,
      r.cue?.speaker,
      r.cue?.text,
      ...items.flatMap((item) => [
        ordinal(item.index),
        item.shot.title,
        ...(r.cue
          ? []
          : (item.clip.script?.lines.flatMap((line) => [
              line.speaker,
              line.text,
            ]) ?? [])),
      ]),
    ].some((s) => s?.toLocaleLowerCase().includes(needle))
  })
}

// Large cuts use an explicit filter, then a separate selection. Never truncate
// a preset or make a hidden paid selection just because the search changed.
export function SceneTargets({
  options,
  targets,
  block,
  speech,
  change,
}: Props) {
  const tx = useText()
  const onlyId = useId()
  const selected = new Set(targets)
  const [missing, fresh] = useState(false)
  const [scope, set] = useState<Scope>('scopeAll')
  const [query, write] = useState('')
  const text = query.trim().toLocaleLowerCase()
  const needle = useDeferredValue(text)
  const [page, turn] = useState(() =>
    Math.max(
      0,
      Math.floor(options.findIndex((r) => selected.has(r.id)) / LIMIT),
    ),
  )
  const [only, show] = useState(false)
  const large = options.length > LIMIT
  const activeScope =
    scope === 'scopeEpisode' && !block.episode ? 'scopeAll' : scope
  const scoped = useMemo(
    () =>
      filterRows(
        options,
        block,
        large ? activeScope : 'scopeAll',
        large ? needle : '',
        large && missing,
      ),
    [block, large, needle, options, activeScope, missing],
  )
  const focus = large && only && targets.length > 0
  const match = focus ? options.filter((r) => selected.has(r.id)) : scoped
  const pages = Math.ceil(match.length / LIMIT)
  const i = focus ? 0 : Math.max(0, Math.min(page, pages - 1))
  const visible = match.slice(i * LIMIT, (i + 1) * LIMIT)
  const add = visible.filter((r) => !selected.has(r.id))
  const left = LIMIT - selected.size
  const hidden = selected.size - (visible.length - add.length)
  const reset = () => {
    turn(0)
    show(false)
  }
  const clear = () => {
    change([])
    show(false)
  }
  const preset: Scope[] = [
    'scopeBlock',
    ...(block.episode ? ['scopeEpisode' as const] : []),
    ...(speech && !large ? ['targetUnvoiced' as const] : []),
    'scopeAll',
  ]
  return (
    <>
      {large ? (
        <div className="cs-target-search">
          <small>{tx('runLimit')}</small>
          {!focus && (
            <>
              <Input
                type="search"
                inputSize="sm"
                value={query}
                leftIcon={<Search />}
                placeholder={tx('targetSearch')}
                aria-label={tx('targetSearch')}
                onChange={(e) => {
                  write(e.target.value)
                  reset()
                }}
              />
              <SegmentedControl
                size="sm"
                fullWidth
                aria-label={tx('targetFilter')}
                value={activeScope}
                options={preset.map((value) => ({ value, label: tx(value) }))}
                onValueChange={(v) => {
                  set(v)
                  reset()
                }}
              />
              {speech && (
                <Label className="cs-run-field" htmlFor={onlyId}>
                  <Checkbox
                    id={onlyId}
                    checked={missing}
                    aria-label={tx('targetUnvoiced')}
                    onCheckedChange={(v) => {
                      fresh(v)
                      reset()
                    }}
                  />
                  {tx('targetUnvoiced')}
                </Label>
              )}
            </>
          )}
          <div className="cs-run-scopes">
            {!!selected.size && (
              <Button
                size="sm"
                variant={focus ? 'secondary' : 'ghost'}
                aria-pressed={focus}
                onClick={() => show(!focus)}
              >
                {tx(focus ? 'targetBack' : 'targetPicked')}
              </Button>
            )}
            {add.length > 0 && add.length <= left && (
              <Button
                size="sm"
                variant="ghost"
                disabled={text !== needle}
                onClick={() => change([...targets, ...add.map((r) => r.id)])}
              >
                <Check />
                {tx('targetAdd', { n: add.length })}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={!targets.length}
              onClick={clear}
            >
              {tx('scopeClear')}
            </Button>
          </div>
          {hidden > 0 && (
            <small>
              <output>{tx('targetHidden', { n: hidden })}</output>
            </small>
          )}
          {add.length > left && left > 0 && (
            <small>{tx('targetSome', { n: left })}</small>
          )}
          {pages > 1 && (
            <div className="cs-target-pager">
              <Tool
                label={tx('targetLess')}
                disabled={i === 0}
                onClick={() => turn(i - 1)}
              >
                <ChevronLeft />
              </Tool>
              <small>
                {tx('targetPages', { n: match.length, i: i + 1, pages })}
              </small>
              <Tool
                label={tx('targetMore')}
                disabled={i + 1 === pages}
                onClick={() => turn(i + 1)}
              >
                <ChevronRight />
              </Tool>
            </div>
          )}
          {!visible.length && <small>{tx('targetNoMatch')}</small>}
        </div>
      ) : (
        <div className="cs-run-scopes">
          {preset.map((key) => {
            const rows = filterRows(options, block, key, '')
            return (
              <Button
                size="sm"
                variant="ghost"
                key={key}
                disabled={!rows.length}
                onClick={() => change(rows.map((t) => t.id))}
              >
                {tx(key === 'targetUnvoiced' ? 'runFresh' : key)}
              </Button>
            )
          })}
          <Button size="sm" variant="ghost" onClick={clear}>
            {tx('scopeClear')}
          </Button>
        </div>
      )}
      <div
        className="cs-run-options"
        key={[i, needle, activeScope, focus, missing].join('/')}
      >
        {visible.map((row) => (
          <PickTarget
            key={row.id}
            row={row}
            checked={selected.has(row.id)}
            disabled={
              (!focus && large && text !== needle) ||
              (left === 0 && !selected.has(row.id))
            }
            set={(on) => {
              const next = on
                ? [...targets, row.id]
                : targets.filter((id) => id !== row.id)
              if (!next.length) show(false)
              change(next)
            }}
          />
        ))}
      </div>
    </>
  )
}

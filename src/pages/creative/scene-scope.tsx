import { useState, useLayoutEffect, useRef, useMemo } from 'react'
import { ArrowRight, Check, LockKeyhole, Search } from 'lucide-react'
import { PIN_LIMIT, type Role } from '@/api/creative-script'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { ScenePager } from './scene-pager'
import type { Block } from './scene-tree'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogHeader,
  DialogContent,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { useText } from './common'
import { LookImage } from './look-image'
import { shotNumber } from './scene-search'
import { ordinal, ScenePoster } from './scene-index'
import { bind, pinsAtCapacity } from './scene-edits'
import { useSession } from './session'
import type { SceneFocus } from './scene-viewer'
import type { Segment } from './timeline'

const PAGE = 32
const filters = ['scopeAll', 'scopeSource', 'scopeExceptions'] as const

export function ApplyLook({
  tree,
  block,
  item,
  role,
  close,
}: SceneFocus & { role: Role; close: () => void }) {
  const { store } = useSession(),
    tx = useText()
  const versions = role.versions
  const [version, change] = useState(versions.at(-1)!.id)
  const candidate = versions.find((v) => v.id === version)!
  const num = versions.indexOf(candidate) + 1
  const rows = useMemo(
    () => tree.blocks.flatMap((b) => b.items.map((s) => ({ b, s }))),
    [tree],
  )
  const pin = (s: Segment) =>
    s.clip.script?.pins.find((p) => p.role_id === role.id)
  const before = (s: Segment) =>
    versions.findIndex((v) => v.id === pin(s)?.version_id) + 1
  const full = (s: Segment) => pinsAtCapacity(s.clip, role.id)
  const editable = (s: Segment) =>
    !s.clip.locked && !full(s) && pin(s)?.version_id !== version
  const automatic = (s: Segment) => editable(s) && !pin(s)?.exception
  const [picks, pick] = useState(
    () => new Set(automatic(item) ? [item.clip.id] : []),
  )
  const selected = rows.filter(({ s }) => editable(s) && picks.has(s.clip.id))
  const episodes = new Set(
    selected.flatMap((r) => (r.b.episode ? [r.b.episode.id] : [])),
  )
  const set = (shots: Segment[], on: boolean, replace = false) => {
    const next = replace ? new Set<string>() : new Set(picks)
    for (const s of shots.filter(editable)) {
      if (on) next.add(s.clip.id)
      else next.delete(s.clip.id)
    }
    if (!next.size || replace) view(null)
    pick(next)
  }
  const large = rows.length > PAGE
  const [kind, filter] = useState<(typeof filters)[number]>('scopeAll')
  const [word, search] = useState('')
  const [page, turn] = useState<number | null>(null)
  const [only, view] = useState<number | null>(null)
  const input = word.trim().toLocaleLowerCase()
  const n = shotNumber(input)
  const reviewing = large && only !== null && !!selected.length
  const matches = reviewing
    ? selected
    : rows.filter(({ b, s }) => {
        const p = pin(s)
        if (kind === 'scopeSource' && (!p || !automatic(s))) return false
        if (kind === 'scopeExceptions' && !p?.exception) return false
        if (n !== undefined) return s.index + 1 === n
        return (
          !input ||
          [
            b.episode?.title,
            b.scene?.title,
            s.shot.title,
            s.shot.note,
            p?.exception,
          ].some((text) => text?.toLocaleLowerCase().includes(input))
        )
      })
  const pages = Math.ceil(matches.length / PAGE)
  const index = Math.max(
    0,
    Math.min(
      pages - 1,
      reviewing ? only : (page ?? Math.floor(item.index / PAGE)),
    ),
  )
  const visible = matches.slice(index * PAGE, (index + 1) * PAGE)
  const hidden =
    selected.length - visible.filter(({ s }) => picks.has(s.clip.id)).length
  const extra = visible
    .map((r) => r.s)
    .filter((s) => automatic(s) && !picks.has(s.clip.id))
  const skipped = rows.filter(({ s }) => full(s)).length
  // Header checkboxes only affect rows currently in view, even if one scene
  // stretches across several pages. Presets deliberately replace the entire set.
  const groups = new Map<Block, Segment[]>()
  for (const { b, s } of visible) {
    if (!groups.has(b)) groups.set(b, [])
    groups.get(b)!.push(s)
  }
  const anchor = useRef<HTMLLabelElement>(null)
  useLayoutEffect(() => {
    if (large && page === null && !reviewing)
      anchor.current?.scrollIntoView?.({
        block: 'nearest',
        behavior: 'instant',
      })
  }, [large, page, reviewing])
  function locate() {
    search('')
    filter('scopeAll')
    turn(null)
    view(null)
  }
  const scopes = [
    ['scopeThis', [item]],
    ['scopeBlock', block.items],
    [
      'scopeEpisode',
      rows
        .filter((r) => block.episode && r.b.episode?.id === block.episode.id)
        .map((r) => r.s),
    ],
    [
      'scopeUsed',
      rows.filter(({ s }) => !!pin(s) && !pin(s)?.exception).map((r) => r.s),
    ],
    ['scopeAll', rows.map((r) => r.s)],
    ['scopeClear', []],
  ] as const
  const old = versions.find((v) => v.id === pin(item)?.version_id)
  const apply = () => {
    const ids = new Set(selected.map(({ s }) => s.clip.id))
    if (
      ids.size &&
      store
        .getState()
        .edit((doc) => ({ document: bind(doc, ids, role.id, candidate.id) }))
    )
      close()
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent
        modal
        size={large ? '2xl' : 'lg'}
        className={large ? 'cs-scope-room' : 'cs-scope-panel'}
      >
        <DialogHeader>
          <DialogTitle>{tx('lookRange')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-look-scope">
          <div className="cs-scope-meta">
            <div className="cs-look-choice">
              {old && old.id !== version && (
                <>
                  <div>
                    <small>
                      {tx('chapTitle', {
                        name: tx('lookCurrent'),
                        n: versions.indexOf(old) + 1,
                      })}
                    </small>
                    <LookImage role={role} look={old} />
                    <strong>{old.name}</strong>
                    <p>{old.note}</p>
                  </div>
                  <ArrowRight />
                </>
              )}
              <div>
                <small>
                  {tx('chapTitle', { name: tx('lookTarget'), n: num })}
                </small>
                <LookImage role={role} look={candidate} />
                <strong>{candidate.name}</strong>
                <p>{candidate.note}</p>
              </div>
            </div>
            {versions.length > 1 && (
              <SelectWithSearch
                ariaLabel={tx('lookVersion')}
                value={version}
                onChange={(id) => {
                  if (id) {
                    change(id)
                    pick(new Set())
                    locate()
                  }
                }}
                options={versions
                  .map((v, i) => ({
                    value: v.id,
                    label: tx('chapTitle', { name: v.name, n: i + 1 }),
                  }))
                  .reverse()}
              />
            )}
            <p>{tx('lookHow')}</p>
            {!!skipped && <p>{tx('scopeBlocked', { n: skipped })}</p>}
            {large && <strong>{tx('scopePreset')}</strong>}
            <fieldset
              className="cs-scope-tools"
              aria-label={tx('scopeTargets')}
            >
              {scopes.map(([key, list]) => (
                <Button
                  key={key}
                  size="sm"
                  variant="outline"
                  disabled={key !== 'scopeClear' && !list.some(automatic)}
                  onClick={() => {
                    set(list.filter(automatic), true, true)
                    if (key !== 'scopeClear') {
                      locate()
                      if (
                        large &&
                        (key === 'scopeUsed' ||
                          key === 'scopeEpisode' ||
                          key === 'scopeAll')
                      )
                        view(0)
                    }
                  }}
                >
                  {tx(key)}
                </Button>
              ))}
            </fieldset>
          </div>
          <div className="cs-scope-browse">
            {large && (
              <>
                {!reviewing && (
                  <>
                    <Input
                      inputSize="sm"
                      type="search"
                      value={word}
                      aria-label={tx('scopeSearch')}
                      placeholder={tx('scopePlaceholder')}
                      leftIcon={<Search />}
                      onChange={(e) => {
                        search(e.target.value)
                        turn(0)
                      }}
                    />
                    <SegmentedControl
                      size="sm"
                      fullWidth
                      aria-label={tx('scopeMarkTitle')}
                      value={kind}
                      options={filters.map((value) => ({
                        value,
                        label: tx(value),
                      }))}
                      onValueChange={(v) => {
                        filter(v)
                        turn(0)
                      }}
                    />
                  </>
                )}
                <div className="cs-scope-tools">
                  {!!selected.length && (
                    <Button
                      size="sm"
                      variant={reviewing ? 'secondary' : 'ghost'}
                      aria-pressed={reviewing}
                      onClick={() => view(reviewing ? null : 0)}
                    >
                      {tx(reviewing ? 'targetBack' : 'targetPicked')}
                    </Button>
                  )}
                  {!reviewing && !!extra.length && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => set(extra, true)}
                    >
                      {tx('scopeChoosePage', { n: extra.length })}
                    </Button>
                  )}
                  {(reviewing || page !== null) && (
                    <Button size="sm" variant="ghost" onClick={locate}>
                      {tx('scopeFind')}
                    </Button>
                  )}
                </div>
                <ScenePager
                  index={index}
                  pages={pages}
                  count={matches.length}
                  turn={reviewing ? view : turn}
                />
                {!visible.length && <p>{tx('targetNoMatch')}</p>}
              </>
            )}

            <div
              className="cs-scope-rows"
              key={[index, kind, input, reviewing].join('/')}
            >
              {[...groups].map(([b, items]) => {
                const group = items.filter(automatic),
                  n = group.filter((s) => picks.has(s.clip.id)).length
                const title =
                  [b.episode?.title, b.scene?.title]
                    .filter(Boolean)
                    .join(' · ') || tx('noScene')
                const name =
                  items.length === b.items.length
                    ? title
                    : tx('scopePart', { name: title })
                return (
                  <section key={b.id} aria-label={title}>
                    {items.length > 1 && group.length > 0 && (
                      <Label
                        className="cs-scope-group"
                        htmlFor={'group-' + b.id}
                      >
                        <Checkbox
                          id={'group-' + b.id}
                          aria-label={name}
                          checked={n > 0 && n === group.length}
                          indeterminate={n > 0 && n < group.length}
                          onCheckedChange={(on) => set(group, on)}
                        />
                        <strong>{name}</strong>
                        <small>
                          {n} / {group.length}
                        </small>
                      </Label>
                    )}
                    {items.map((s) => {
                      const id = s.clip.id,
                        chosen = picks.has(id) && editable(s)
                      return (
                        <Label
                          key={id}
                          className="cs-scope-row"
                          ref={s === item ? anchor : undefined}
                          aria-current={s === item ? true : undefined}
                          data-selected={chosen}
                          htmlFor={'clip-' + id}
                        >
                          <Checkbox
                            id={'clip-' + id}
                            aria-label={tx('scopeShot', {
                              n: s.index + 1,
                              title: s.shot.title,
                            })}
                            aria-describedby={'clip-detail-' + id}
                            checked={chosen}
                            disabled={!editable(s)}
                            onCheckedChange={(on) => set([s], on)}
                          />
                          <ScenePoster item={s} />
                          <span id={'clip-detail-' + id}>
                            {(items.length === 1 || !group.length) && (
                              <small>{title}</small>
                            )}
                            <strong>
                              {ordinal(s.index)} · {s.shot.title}
                            </strong>
                            {full(s) && (
                              <small>
                                {tx('scopeOverflow', { n: PIN_LIMIT })}
                              </small>
                            )}
                            {pin(s)?.exception && (
                              <small>{pin(s)?.exception}</small>
                            )}
                          </span>
                          {s.clip.locked && (
                            <LockKeyhole aria-label={tx('sceneClipLocked')} />
                          )}
                          <code>
                            {before(s)
                              ? tx('lookRevShort', { n: before(s) })
                              : '–'}
                          </code>
                          {chosen ? (
                            <>
                              <ArrowRight />
                              <code>{tx('lookRevShort', { n: num })}</code>
                            </>
                          ) : (
                            before(s) === num && <Check />
                          )}
                        </Label>
                      )
                    })}
                  </section>
                )
              })}
            </div>
          </div>
        </DialogBody>
        <DialogFooter className="cs-scope-foot">
          <output className="cs-scope-total">
            {tx('lookSelecting', { n: selected.length, e: episodes.size })}
            {hidden > 0 && <small>{tx('targetHidden', { n: hidden })}</small>}
            {selected.some((r) => pin(r.s)?.exception) && (
              <small>{tx('scopeChange')}</small>
            )}
          </output>
          <Button variant="outline" onClick={close}>
            {tx('cancel')}
          </Button>
          <Button disabled={!selected.length} onClick={apply}>
            {tx('lookConfirm', { n: selected.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

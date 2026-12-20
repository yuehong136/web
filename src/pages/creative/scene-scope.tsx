import { useState } from 'react'
import { ArrowRight, Check, LockKeyhole } from 'lucide-react'
import type { Role } from '@/api/creative-script'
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
import { ordinal, ScenePoster } from './scene-index'
import { bind } from './scene-edits'
import { useSession } from './session'
import type { SceneFocus } from './scene-viewer'
import type { Segment } from './timeline'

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
  const rows = tree.blocks.flatMap((b) => b.items.map((s) => ({ b, s })))
  const pin = (s: Segment) =>
    s.clip.script?.pins.find((p) => p.role_id === role.id)
  const before = (s: Segment) =>
    versions.findIndex((v) => v.id === pin(s)?.version_id) + 1
  const editable = (s: Segment) =>
    !s.clip.locked && pin(s)?.version_id !== version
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
    pick(next)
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
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{tx('lookRange')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-look-scope">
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
          <fieldset className="cs-scope-tools" aria-label={tx('scopeTargets')}>
            {scopes.map(([key, list]) => (
              <Button
                key={key}
                size="sm"
                variant="outline"
                disabled={key !== 'scopeClear' && !list.some(automatic)}
                onClick={() => set(list.filter(automatic), true, true)}
              >
                {tx(key)}
              </Button>
            ))}
          </fieldset>
          <div className="cs-scope-rows">
            {tree.blocks.map((b) => {
              const group = b.items.filter(automatic),
                n = group.filter((s) => picks.has(s.clip.id)).length
              const name =
                [b.episode?.title, b.scene?.title]
                  .filter(Boolean)
                  .join(' · ') || tx('noScene')
              return (
                <section key={b.id}>
                  <Label className="cs-scope-group" htmlFor={'group-' + b.id}>
                    <Checkbox
                      id={'group-' + b.id}
                      aria-label={name}
                      checked={n > 0 && n === group.length}
                      indeterminate={n > 0 && n < group.length}
                      disabled={!group.length}
                      onCheckedChange={(on) => set(group, on)}
                    />
                    <strong>{name}</strong>
                    <small>
                      {n} / {group.length}
                    </small>
                  </Label>
                  {b.items.map((s) => {
                    const id = s.clip.id,
                      chosen = picks.has(id) && editable(s)
                    return (
                      <Label
                        key={id}
                        className="cs-scope-row"
                        data-selected={chosen}
                        htmlFor={'clip-' + id}
                      >
                        <Checkbox
                          id={'clip-' + id}
                          aria-label={tx('scopeShot', {
                            n: s.index + 1,
                            title: s.shot.title,
                          })}
                          checked={chosen}
                          disabled={!editable(s)}
                          onCheckedChange={(on) => set([s], on)}
                        />
                        <ScenePoster item={s} />
                        <span>
                          <strong>
                            {ordinal(s.index)} · {s.shot.title}
                          </strong>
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
        </DialogBody>
        <DialogFooter>
          <output className="cs-scope-total">
            {tx('lookSelecting', { n: selected.length, e: episodes.size })}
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

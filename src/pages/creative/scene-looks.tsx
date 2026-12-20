import { useId, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  CopyPlus,
  ImagePlus,
  Pin,
  PinOff,
  Plus,
} from 'lucide-react'
import { newId } from '@/api/creative'
import type { Look, Role } from '@/api/creative-script'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { Tool, useText } from './common'
import { ChooseImage } from './project-image'
import { icons, LookImage } from './look-image'
import { PIN_LIMIT } from '@/api/creative-script'
import { addVersion, bind, pinsAtCapacity } from './scene-edits'
import { ApplyLook } from './scene-scope'
import type { SceneFocus } from './scene-viewer'
import { useSession } from './session'
import styles from './scene-looks.css?inline'

const names = {
  character: 'lookCharacter',
  place: 'lookPlace',
  prop: 'lookProp',
} as const
type Edit = { role?: Role; from?: Look }
function LookEditor({
  role,
  from,
  item,
  close,
  done,
}: Edit &
  Pick<SceneFocus, 'item'> & {
    close: () => void
    done: (id: string) => void
  }) {
  const tx = useText(),
    { store } = useSession()
  const uid = useId()
  const [name, setName] = useState(from?.name ?? '')
  const [note, setNote] = useState(from?.note ?? '')
  const [image, setImage] = useState(
    from?.asset_id ??
      (item.asset?.kind === 'image' && !role ? item.asset.id : null),
  )
  const [kind, setKind] = useState<Role['kind']>(role?.kind ?? 'character')
  const full = pinsAtCapacity(item.clip, role?.id)
  const [pin, mark] = useState(!full && !role && !item.clip.locked)
  const same =
    !!from &&
    name.trim() === from.name &&
    note.trim() === from.note &&
    image === from.asset_id
  function create() {
    const id = role?.id ?? newId()
    const look = {
      id: newId(),
      name: name.trim(),
      note: note.trim(),
      asset_id: image,
    }
    if (!look.name || same) return
    const ok = store.getState().edit((doc) => {
      const updated = addVersion(doc, id, kind, look)
      return {
        document: pin
          ? bind(updated, new Set([item.clip.id]), id, look.id)
          : updated,
      }
    })
    if (ok) done(id)
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent modal size="sm">
        <DialogHeader>
          <DialogTitle>{tx(role ? 'lookNewVersion' : 'lookAdd')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="cs-form cs-look-editor">
          {role && from ? (
            <p>
              {tx('lookNewFrom', {
                name: from.name,
                n: role.versions.indexOf(from) + 1,
              })}
            </p>
          ) : (
            <SegmentedControl
              aria-label={tx('lookType')}
              fullWidth
              value={kind}
              onValueChange={setKind}
              options={(['character', 'place', 'prop'] as const).map(
                (value) => {
                  const Icon = icons[value]
                  return { value, label: tx(names[value]), icon: <Icon /> }
                },
              )}
            />
          )}
          <div className="cs-look-photo">
            <ChooseImage
              label={tx('lookPhoto')}
              selected={image}
              fallback={tx('lookText')}
              onPick={setImage}
            />
          </div>
          <Input
            id={uid + 'name'}
            label={tx('lookName')}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Label htmlFor={uid + 'note'}>
            {tx('lookDetail')}
            <Textarea
              id={uid + 'note'}
              value={note}
              maxLength={600}
              placeholder={tx('lookExample')}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
            />
          </Label>
          {role && <p>{tx('lookKeep')}</p>}
          {full && <p>{tx('scopeOverflow', { n: PIN_LIMIT })}</p>}
          {!full && !item.clip.locked && (
            <Label className="cs-check" htmlFor={uid + 'pin'}>
              <Checkbox id={uid + 'pin'} checked={pin} onCheckedChange={mark} />
              {tx(role ? 'lookPinNext' : 'lookMark')}
            </Label>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {tx('cancel')}
          </Button>
          <Button onClick={create} disabled={!name.trim() || same}>
            <Check />
            {tx(role ? 'lookNewVersion' : 'lookCreate')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function VersionCard({
  role,
  selected,
  item,
  open,
  update,
}: Pick<SceneFocus, 'item'> & {
  role: Role
  selected: boolean
  open: () => void
  update: (edit: Edit) => void
}) {
  const tx = useText(),
    { store } = useSession()
  const id = useId()
  const [explain, show] = useState(false),
    [reason, setReason] = useState('')
  const pin = item.clip.script?.pins.find((p) => p.role_id === role.id)
  const last = role.versions.at(-1)!
  const index = role.versions.findIndex((v) => v.id === pin?.version_id)
  const current = role.versions[index]
  const stale = !!current && last !== current
  const locked = item.clip.locked
  const full = pinsAtCapacity(item.clip, role.id)
  function apply(version: string | null, exception = '') {
    const ok = store.getState().edit((doc) => ({
      document: bind(doc, new Set([item.clip.id]), role.id, version, exception),
    }))
    if (ok) show(false)
  }
  return (
    <article className="cs-look-card" data-stale={stale && !pin?.exception}>
      <button
        type="button"
        onClick={open}
        className="cs-look-head"
        aria-expanded={selected}
      >
        <LookImage role={role} look={current ?? last} />
        <span>
          <strong>{current?.name ?? last.name}</strong>
          <small>
            {tx('chapTitle', {
              name: tx(names[role.kind]),
              n: current ? index + 1 : role.versions.length,
            })}
            {stale && (
              <span className={pin?.exception ? '' : 'cs-seq-warn'}>
                {pin?.exception ? <Pin /> : <AlertTriangle />}
                {tx(pin?.exception ? 'lookException' : 'lookOld')}
              </span>
            )}
          </small>
        </span>
        <ChevronRight />
      </button>
      {selected && (
        <div className="cs-look-info">
          {(current ?? last).note && <p>{(current ?? last).note}</p>}
          {pin?.exception && <p>{pin.exception}</p>}
          {stale && (
            <div className="cs-look-new">
              <LookImage role={role} look={last} />
              <div>
                <small>
                  {tx('chapTitle', {
                    name: tx('lookLatest'),
                    n: role.versions.length,
                  })}
                </small>
                <strong>{last.name}</strong>
                <p>{last.note}</p>
              </div>
            </div>
          )}
          {full && <p>{tx('scopeOverflow', { n: PIN_LIMIT })}</p>}
          {!full && !locked && (!current || stale) && (
            <Button
              size="sm"
              variant={stale ? 'default' : 'outline'}
              onClick={() => apply(last.id)}
            >
              <Pin />
              {tx('lookApplyName', {
                name: last.name,
                n: role.versions.length,
              })}
            </Button>
          )}
          {stale &&
            !locked &&
            (pin?.exception ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => apply(current.id)}
              >
                {tx('lookNoFlag')}
              </Button>
            ) : explain ? (
              <div className="cs-line">
                <Input
                  id={id}
                  aria-label={tx('lookWhy')}
                  maxLength={160}
                  placeholder={tx('lookWhyHint')}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <Tool
                  label={tx('lookException')}
                  disabled={!reason.trim()}
                  onClick={() => apply(current.id, reason.trim())}
                >
                  <Check />
                </Tool>
              </div>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => show(true)}>
                {tx('lookFlag')}
              </Button>
            ))}
          <div className="cs-line">
            <Button
              variant="outline"
              size="sm"
              onClick={() => update({ role })}
            >
              {tx('lookCompare')}
            </Button>
            <Tool
              label={tx('lookNewVersion')}
              disabled={role.versions.length >= 48}
              onClick={() => update({ role, from: last })}
            >
              <CopyPlus />
            </Tool>
            {pin && (
              <Tool
                label={tx('lookRemove')}
                disabled={locked}
                onClick={() => apply(null)}
              >
                <PinOff />
              </Tool>
            )}
          </div>
        </div>
      )}
    </article>
  )
}

export function SceneLooks(props: SceneFocus) {
  const { tree, item } = props
  const { store } = useSession(),
    tx = useText()
  const [picked, select] = useState<string | null>(null)
  const [edit, update] = useState<Edit | null>(null)
  const [filter, search] = useState('')
  const roles = tree.catalog.roles
  const pinned = new Set(item.clip.script?.pins.map((p) => p.role_id))
  const risk = roles.find((r) =>
    item.clip.script?.pins.some(
      (p) =>
        p.role_id === r.id &&
        p.version_id !== r.versions.at(-1)?.id &&
        !p.exception,
    ),
  )
  const chosen = picked ?? risk?.id ?? [...pinned][0] ?? roles[0]?.id
  const found = roles.filter(
    (r) =>
      !filter.trim() ||
      r.versions.some((v) =>
        v.name.toLowerCase().includes(filter.trim().toLowerCase()),
      ),
  )
  const adding = () => {
    store.setState({ playing: false })
    update({})
  }
  function cards(group: Role[], title: 'lookHere' | 'lookOthers') {
    if (!group.length) return null
    return (
      <section>
        <div className="cs-line">
          <strong>{tx(title)}</strong>
          <small>{group.length}</small>
        </div>
        {group.map((role) => (
          <VersionCard
            key={role.id + item.clip.id}
            role={role}
            item={item}
            selected={chosen === role.id}
            open={() => select(chosen === role.id ? '' : role.id)}
            update={(next) => {
              store.setState({ playing: false })
              update(next)
            }}
          />
        ))}
      </section>
    )
  }
  return (
    <div className="cs-seq-form">
      <style>{styles}</style>
      <section className="cs-seq-setup">
        {!roles.length && (
          <>
            <ImagePlus />
            <strong>{tx('lookIntro')}</strong>
            <p>{tx('lookUse')}</p>
          </>
        )}
        <div className="cs-line">
          <Button
            variant={roles.length ? 'outline' : 'default'}
            size="sm"
            disabled={roles.length >= 256}
            onClick={adding}
          >
            <Plus />
            {tx('lookAdd')}
          </Button>
          {tree.risks.size > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const ids = Array.from(tree.risks)
                const id = ids[(ids.indexOf(item.clip.id) + 1) % ids.length]
                const next = tree.locate
                  .get(id)
                  ?.items.find((i) => i.clip.id === id)
                if (next) {
                  store.getState().move(next.start, id)
                  select(null)
                  search('')
                }
              }}
            >
              <AlertTriangle className="cs-seq-warn" />
              {tx('lookResolve', { n: tree.risks.size })}
            </Button>
          )}
        </div>
        {roles.length > 5 && (
          <Input
            type="search"
            aria-label={tx('lookName')}
            placeholder={tx('lookName')}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        )}
        {!!roles.length && <p>{tx('lookPictureHint')}</p>}
        {!!roles.length && !found.length && <p>{tx('noMatches')}</p>}
      </section>
      {cards(
        found.filter((r) => pinned.has(r.id)),
        'lookHere',
      )}
      {cards(
        found.filter((r) => !pinned.has(r.id)),
        'lookOthers',
      )}
      {edit &&
        (edit.role && !edit.from ? (
          <ApplyLook {...props} role={edit.role} close={() => update(null)} />
        ) : (
          <LookEditor
            {...edit}
            item={item}
            close={() => update(null)}
            done={(id) => {
              update(null)
              select(id)
              search('')
            }}
          />
        ))}
    </div>
  )
}

import { useId, useState } from 'react'
import { Check } from 'lucide-react'
import { newId } from '@/api/creative'
import type { Cut } from '@/api/creative-document'
import { PIN_LIMIT, type Look, type Role } from '@/api/creative-script'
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
import { useText } from './common'
import { ChooseImage } from './project-image'
import { icons } from './look-image'
import { addVersion, bind, pinsAtCapacity } from './scene-edits'
import type { SceneFocus } from './scene-viewer'
import { useSession } from './session'

export const lookNames = {
  character: 'lookCharacter',
  place: 'lookPlace',
  prop: 'lookProp',
} as const
export type LookEdit = { role?: Role; from?: Look }
export function LookEditor({
  role,
  from,
  item,
  close,
  done,
  preview,
}: LookEdit &
  Pick<SceneFocus, 'item'> & {
    close: () => void
    done: (id: string) => void
    preview?: (document: Cut) => void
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
    const edit = (doc: Cut) => {
      const updated = addVersion(doc, id, kind, look)
      return {
        document: pin
          ? bind(updated, new Set([item.clip.id]), id, look.id)
          : updated,
      }
    }
    if (preview) {
      preview(edit(store.getState().doc).document)
      return
    }
    if (store.getState().edit(edit)) done(id)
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
                  return { value, label: tx(lookNames[value]), icon: <Icon /> }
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
            {tx(preview ? 'sqApply' : role ? 'lookNewVersion' : 'lookCreate')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { Clapperboard, ImagePlus, Layers, CornerDownRight } from 'lucide-react'
import type { Shoot, ShootModel } from '@/api/creative-shoots'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useSession } from './session'
import { useTake, useSetup } from './shoot-store'
import { chosen, numberTag } from './direction'
import { useText } from './common'

export function TakeNext({
  receipt,
  index,
  models,
  reveal,
}: {
  receipt: Shoot
  index: number
  models: ShootModel[]
  reveal: () => void
}) {
  const { library } = useSession()
  const tx = useText()
  const draft = useTake()
  const state = useSetup((s) => s)
  const { source, editRefs } = state
  const item = receipt.items[index]
  // A masked video edit retains the precise still alongside the conformed clip.
  const image = [item.asset_id, item.raw_id]
    .map((id) => id && library.get(id))
    .find((asset) => asset && asset.kind === 'image')
  if (!image || source.locked || !source.asset || source.asset.id === image.id)
    return null
  const asRef =
    !!chosen(state, 'edit', models) &&
    editRefs.length < 3 &&
    !editRefs.includes(image.id)
  const asFirst =
    source.clip &&
    source.size[0] !== source.size[1] &&
    chosen(state, 'motion', models)?.routes.includes('first')
  const asPlate = source.layer?.kind === 'image'
  if (!asRef && !asFirst && !asPlate) return null
  const target = numberTag(source.number) + ' · ' + source.name
  const apply = (operation: 'edit' | 'motion' | 'layout') => {
    if (operation === 'layout') state.samplePatch({ picture_id: image.id })
    draft.setState({
      operation,
      playing: false,
      history: false,
      preview: null,
      ...(operation === 'edit' ? { editRefs: [...editRefs, image.id] } : {}),
      ...(operation === 'motion'
        ? { first: image.id, role: 'first' as const }
        : {}),
    })
    reveal()
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline">
          <CornerDownRight />
          {tx('takeNext')}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        aria-label={tx('takeNext')}
        className="cs-next-take"
      >
        <strong>{tx('takeNextTarget', { name: target })}</strong>
        <small>{tx('takeNextHint')}</small>
        {asPlate && (
          <Button size="sm" variant="ghost" onClick={() => apply('layout')}>
            <Layers />
            {tx('takeAsPlate')}
          </Button>
        )}
        {asRef && (
          <Button size="sm" variant="ghost" onClick={() => apply('edit')}>
            <ImagePlus />
            {tx('takeAsRef')}
          </Button>
        )}
        {asFirst && (
          <Button size="sm" variant="ghost" onClick={() => apply('motion')}>
            <Clapperboard />
            {tx('takeAsFirst')}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}

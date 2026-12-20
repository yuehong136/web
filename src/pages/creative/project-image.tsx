import { useState, type ReactNode } from 'react'
import { Check, ImagePlus } from 'lucide-react'
import type { Asset } from '@/api/creative-document'
import { Input } from '@/components/ui/input'
import { useSession } from './session'
import { useText } from './common'
import { Poster, useVisible } from './media'
import './project-image.css'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover'
function Option({
  asset,
  active,
  pick,
}: {
  asset: Asset
  active: boolean
  pick: () => void
}) {
  const space = useSession()
  const { ref, visible } = useVisible<HTMLButtonElement>()
  return (
    <button
      ref={ref}
      type="button"
      title={asset.name}
      aria-label={asset.name}
      aria-pressed={active}
      onClick={pick}
    >
      {visible && <Poster space={space} asset={asset} />}
      {active && <Check />}
    </button>
  )
}

export function ChooseImage({
  selected,
  exclude = [],
  label,
  onPick,
  fallback,
  preview,
}: {
  selected: string | null
  exclude?: string[]
  label: string
  onPick: (id: string | null) => void
  fallback?: string
  preview?: ReactNode
}) {
  const [open, show] = useState(false)
  const [filter, set] = useState('')
  const session = useSession(),
    tx = useText()
  const images = session.data.assets.filter(
    (a) =>
      a.kind === 'image' &&
      !exclude.includes(a.id) &&
      a.name.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()),
  )
  const asset = session.library.get(selected ?? '')
  const pick = (value: string | null) => {
    show(false)
    set('')
    onPick(value)
  }
  return (
    <Popover open={open} onOpenChange={show}>
      <PopoverTrigger
        className="cs-pick-image"
        aria-label={label}
        title={asset?.name ?? label}
      >
        {asset ? (
          <Poster space={session} asset={asset} />
        ) : preview ? (
          preview
        ) : (
          <ImagePlus />
        )}
        <span>{label}</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="cs-take-picker">
        <Input
          aria-label={tx('takeChooseImage')}
          placeholder={tx('takeChooseImage')}
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
        {fallback && (
          <Button variant="ghost" size="sm" onClick={() => pick(null)}>
            {fallback}
          </Button>
        )}
        <div className="cs-picker-thumbs">
          {images.map((a) => (
            <Option
              key={a.id}
              asset={a}
              active={a.id === selected}
              pick={() => pick(a.id)}
            />
          ))}
        </div>
        {!images.length && (
          <small>{tx(filter ? 'noMatches' : 'takeNoRefs')}</small>
        )}
      </PopoverContent>
    </Popover>
  )
}

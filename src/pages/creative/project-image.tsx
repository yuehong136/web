import { useRef, useState, type ReactNode } from 'react'
import { Check, ImagePlus, Upload } from 'lucide-react'
import type { Asset } from '@/api/creative-document'
import { useSession } from './session'
import { useText } from './common'
import { Poster, useVisible } from './media'
import './project-image.css'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
  onFile,
  disabled = false,
}: {
  selected: string | null
  exclude?: string[]
  label: string
  onPick: (id: string | null) => void
  fallback?: string
  preview?: ReactNode
  // Offer a new picture next to the ones already in the project.
  onFile?: (file: File) => void
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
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
        disabled={disabled}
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
        {!images.length && !onFile && (
          <small>{tx(filter ? 'noMatches' : 'takeNoRefs')}</small>
        )}
        {onFile && (
          <>
            {!!filter && !images.length && <small>{tx('noMatches')}</small>}
            <Button
              variant="outline"
              size="sm"
              onClick={() => input.current?.click()}
            >
              <Upload />
              {tx('takeUploadImage')}
            </Button>
            <Input
              ref={input}
              type="file"
              className="hidden"
              accept="image/png,image/jpeg,image/webp"
              aria-label={tx('takeUploadImage')}
              onChange={(e) => {
                const file = e.currentTarget.files?.[0]
                e.currentTarget.value = ''
                if (!file) return
                show(false)
                set('')
                onFile(file)
              }}
            />
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

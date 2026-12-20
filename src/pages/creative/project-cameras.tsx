import { useState } from 'react'
import {
  BookmarkPlus,
  Camera as CameraIcon,
  Check,
  RotateCcw,
  X,
} from 'lucide-react'
import { newId } from '@/api/creative'
import type { Camera } from '@/api/creative-script'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Tool, useText } from './common'
import { useDesk, useSession } from './session'
import { useTake, useSetup } from './shoot-store'
import { bookOf } from './scene-tree'
import { resizeKeys, type Aim } from './take-window'
import styles from './project-cameras.css?inline'

function Path({ keys }: { keys: Aim[] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 72">
      <polyline
        points={keys
          .map((k) => [10 + k.x / 10, 8 + k.y * 0.056].join(','))
          .join(' ')}
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="4 3"
        fill="none"
      />
      {keys.map((k, i) => (
        <circle
          key={k.at}
          cx={10 + k.x / 10}
          cy={8 + k.y * 0.056}
          r={(7 * 100) / k.zoom}
          stroke="currentColor"
          strokeWidth="2"
          fill={i === keys.length - 1 ? 'currentColor' : 'none'}
        />
      ))}
    </svg>
  )
}
const normal = { start: 0, end: 10001, frame: 0 }
export function ProjectCameras() {
  const tx = useText(),
    { caps, store } = useSession(),
    draft = useTake()
  const keys = useSetup((s) => s.keys),
    range = useSetup((s) => s.range)
  const rigs = useDesk((s) => s.doc.book?.cameras)
  const [name, rename] = useState<string | null>(null)
  const [back, remember] = useState<{
    before: Aim[]
    next: Aim[]
    name: string
  } | null>(null)
  const [saved, confirm] = useState('')
  if (!caps.production) return null
  const all = rigs ?? []
  const disabled = range.end - range.start < 2 || keys.length < 2
  const duplicate = all.some((v) => v.title === name?.trim())
  function add() {
    if (!name?.trim() || disabled || duplicate || all.length >= 64) return
    const camera = {
      id: newId(),
      title: name.trim(),
      keys: resizeKeys(keys, normal),
    }
    if (
      store.getState().edit((doc) => ({
        document: {
          ...doc,
          book: { ...bookOf(doc), cameras: [...all, camera] },
        },
      }))
    ) {
      rename(null)
      remember(null)
      confirm(camera.id)
    }
  }
  function apply(move: Camera) {
    const next = resizeKeys(move.keys, range)
    remember({ before: keys, next, name: move.title })
    confirm('')
    draft.setState({
      playing: false,
      keys: next,
      range: { ...range, frame: range.start },
    })
  }
  return (
    <section className="cs-rigs">
      <style>{styles}</style>
      <div className="cs-line">
        <strong>{tx('rigTitle')}</strong>
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled || all.length >= 64}
          onClick={() => {
            draft.setState({ playing: false })
            rename(name === null ? '' : null)
            confirm('')
          }}
        >
          <BookmarkPlus />
          {tx('rigKeep')}
        </Button>
      </div>
      {all.length >= 64 && <p className="cs-muted">{tx('rigFull')}</p>}
      {name !== null && (
        <div className="cs-rig-add">
          <Input
            maxLength={120}
            value={name}
            placeholder={tx('rigEntry')}
            aria-label={tx('rigName')}
            error={duplicate ? tx('rigDuplicate') : undefined}
            onChange={(e) => rename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault()
                add()
              }
              if (e.key === 'Escape') {
                e.stopPropagation()
                rename(null)
              }
            }}
          />
          <Tool
            label={tx('rigSave')}
            disabled={disabled || duplicate || !name.trim()}
            onClick={add}
          >
            <Check />
          </Tool>
          <Tool label={tx('cancel')} onClick={() => rename(null)}>
            <X />
          </Tool>
        </div>
      )}
      {all.some((c) => c.id === saved) && (
        <output className="cs-muted">{tx('rigDone')}</output>
      )}
      {back && keys === back.next && (
        <div className="cs-line">
          <output className="cs-muted">
            {tx('rigPreview', { name: back.name })}
          </output>
          <Tool
            label={tx('rigUndo')}
            onClick={() => {
              draft.setState({ keys: back.before, playing: false })
              remember(null)
            }}
          >
            <RotateCcw />
          </Tool>
        </div>
      )}
      {all.length > 0 && (
        <>
          <div className="cs-rig-strip">
            {all
              .slice()
              .reverse()
              .map((c) => (
                <div key={c.id}>
                  <button
                    type="button"
                    className="cs-rig"
                    aria-label={tx('rigUse', { name: c.title })}
                    disabled={disabled}
                    onClick={() => apply(c)}
                  >
                    <Path keys={c.keys} />
                    <span>
                      <strong title={c.title}>
                        <CameraIcon />
                        {c.title}
                      </strong>
                      <small>
                        {tx('rigDetails', {
                          n: c.keys.length,
                          a: c.keys[0].zoom,
                          b: c.keys.at(-1)!.zoom,
                        })}
                      </small>
                    </span>
                  </button>
                  <Tool
                    label={tx('rigRemoved', { name: c.title })}
                    onClick={() =>
                      store.getState().edit((doc) => ({
                        document: {
                          ...doc,
                          book: {
                            ...bookOf(doc),
                            cameras: all.filter((i) => i.id !== c.id),
                          },
                        },
                      }))
                    }
                  >
                    <X />
                  </Tool>
                </div>
              ))}
          </div>
          <p className="cs-muted">{tx('rigGuide')}</p>
        </>
      )}
    </section>
  )
}

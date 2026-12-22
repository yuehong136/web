import { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Eye, EyeOff, Layers3, Loader, X } from 'lucide-react'
import { newId } from '@/api/creative'
import type { Cut } from '@/api/creative-document'
import {
  stageAPI,
  type PlateName,
  type FrameUpload,
} from '@/api/creative-stage'
import { Button } from '@/components/ui/button'
import {
  ModalRoot,
  ModalContent,
  ModalTitle,
  ModalDescription,
  ModalTrigger,
  ModalClose,
} from '@/components/ui/modal-primitives'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { getCurrentLanguage } from '@/locales/i18n'
import { Problem, useText, type Label } from '@/pages/creative/common'
import { useObjectUrl } from '@/pages/creative/media'
import { useDesk, useSession } from '@/pages/creative/session'
import { timecode } from '@/pages/creative/timeline'
import { insertPlates } from '@/pages/creative/stage/plate-board'
import type { PreviewPlate } from '@/pages/creative/stage/plates'
import type { Stage } from '@/pages/creative/stage/use-stage'
import './frame-layers.css'

const names: Record<PlateName, Label> = {
  set: 'pgPlateSet',
  figure: 'pgPlateBody',
  hair: 'pgPlateHair',
  plate: 'pgPlateArmour',
  banner: 'pgPlateSilk',
  prop: 'pgPlateProp',
}
type Frozen = {
  doc: Cut
  time: number
  view: Label
  draft: boolean
  language: FrameUpload['language']
  planes?: PreviewPlate[]
  failed?: boolean
  keys: Map<string, string>
}
function Picture({ png, show = true }: { png: Blob; show?: boolean }) {
  const url = useObjectUrl(png)
  return url ? <img alt="" src={url} hidden={!show} draggable={false} /> : null
}

export function FrameLayers({
  s,
  capture,
  disabled,
}: {
  s: Stage
  capture: (size: [number, number]) => Promise<PreviewPlate[]> | undefined
  disabled: boolean
}) {
  const { assets, pid, caps, store } = useSession()
  const tx = useText()
  const [frozen, setFrozen] = useState<Frozen>()
  const [hidden, setHidden] = useState<PlateName[]>([])
  const serial = useRef(0)
  const sending = useRef(false)
  const [issue, notify] = useState<string>()
  const doc = useDesk((v) => v.doc)
  const frame = s.frame + s.subject.start
  const upload = useMutation({
    mutationFn: (input: FrameUpload) => stageAPI.layers(pid, input),
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
  useEffect(
    () => () => {
      serial.current++
    },
    [],
  )
  const chosen = frozen?.planes?.filter((p) => !hidden.includes(p.piece)) ?? []
  const available = 48 - doc.board.layers.length
  const tooMany = chosen.length > available
  const stale = frozen && doc !== frozen.doc
  const busy = upload.isPending
  function start() {
    s.pause()
    const token = ++serial.current
    const snapshot: Frozen = {
      time: frame,
      doc,
      view: s.eye === 'shot' ? 'pgShot' : 'pgOrbit',
      draft: !!s.active,
      language: getCurrentLanguage().startsWith('zh') ? 'zh' : 'en',
      keys: new Map(),
    }
    setFrozen(snapshot)
    notify(undefined)
    upload.reset()
    setHidden(doc.board.layers.length ? ['set'] : [])
    requestAnimationFrame(async () => {
      if (serial.current !== token) return
      try {
        const planes = await capture(caps.formats[doc.format])
        if (!planes?.length) throw new Error('no_preview')
        if (serial.current === token) setFrozen({ ...snapshot, planes })
      } catch {
        if (serial.current === token) setFrozen({ ...snapshot, failed: true })
      }
    })
  }
  function insert() {
    if (
      !frozen ||
      !chosen.length ||
      tooMany ||
      stale ||
      busy ||
      sending.current ||
      issue
    )
      return
    const tag = chosen.map((p) => p.piece).join('.')
    const key = frozen.keys.get(tag) ?? newId()
    frozen.keys.set(tag, key)
    sending.current = true
    upload.mutate(
      {
        key,
        format: doc.format,
        language: frozen.language,
        frame: frozen.time,
        planes: chosen.map(({ piece, png }) => ({ piece, png })),
      },
      {
        onSuccess(items) {
          assets(items)
          const state = store.getState()
          if (state.doc !== frozen.doc || state.trial || state.committing) {
            notify('plates_in_library')
            return
          }
          if (!state.edit((v) => insertPlates(v, items))) {
            notify('plates_in_library')
            return
          }
          setFrozen(undefined)
          s.board()
        },
        onSettled() {
          sending.current = false
        },
      },
    )
  }
  if (!caps.frame_layers) return null
  const [width, height] = caps.formats[doc.format]
  return (
    <ModalRoot
      open={!!frozen}
      onOpenChange={(next) => {
        if (sending.current) return
        if (next) start()
        else {
          serial.current++
          setFrozen(undefined)
          upload.reset()
        }
      }}
    >
      <ModalTrigger
        render={
          <Button
            className="pg-lift"
            type="button"
            disabled={disabled}
            variant="outline"
            size="sm"
            aria-label={tx('pgLayerFrame')}
          />
        }
      >
        <Layers3 />
        <span>{tx('pgLift')}</span>
      </ModalTrigger>
      <ModalContent className="pg-plates">
        {frozen && (
          <>
            <header>
              <div>
                <ModalTitle className="text-lg font-semibold">
                  {tx('pgLayerFrame')}
                </ModalTitle>
                <ModalDescription>
                  {frozen.draft ? tx('pgAfter') + ' · ' : ''}
                  {tx(frozen.view)} · {timecode(frozen.time)} · {width} ×{' '}
                  {height}
                </ModalDescription>
              </div>
              <ModalClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={busy}
                    aria-label={tx('close')}
                  />
                }
              >
                <X />
              </ModalClose>
            </header>
            {!frozen.planes ? (
              <div className="pg-plate-loading">
                {frozen.failed ? (
                  <>
                    <Problem reason="plates_unavailable" />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={start}
                    >
                      {tx('retry')}
                    </Button>
                  </>
                ) : (
                  <output>
                    <Loader className="size-icon-sm animate-spin" />
                    {tx('pgSeparating')}
                  </output>
                )}
              </div>
            ) : (
              <div className="pg-plate-main">
                <div className="pg-plate-matte">
                  <figure
                    aria-label={tx('pgPlatePreview')}
                    className="pg-plate-stack"
                    style={{
                      aspectRatio: width / height,
                      width: 'min(100cqw, ' + (100 * width) / height + 'cqh)',
                    }}
                  >
                    {frozen.planes.map(({ piece, png }) => (
                      <Picture
                        key={piece}
                        png={png}
                        show={!hidden.includes(piece)}
                      />
                    ))}
                  </figure>
                </div>
                <aside>
                  <h3>{tx('pgChooseParts')}</h3>
                  <div className="pg-plate-list">
                    {[...frozen.planes]
                      .reverse()
                      .map(({ piece, png, thumbnail }) => {
                        const show = !hidden.includes(piece)
                        return (
                          <button
                            type="button"
                            key={piece}
                            aria-pressed={show}
                            disabled={busy || !!issue}
                            onClick={() => {
                              upload.reset()
                              setHidden((prev) =>
                                prev.includes(piece)
                                  ? prev.filter((k) => k !== piece)
                                  : [...prev, piece],
                              )
                            }}
                          >
                            <span>
                              <Picture png={thumbnail ?? png} />
                            </span>
                            {tx(names[piece])}
                            {show ? (
                              <Eye aria-hidden />
                            ) : (
                              <EyeOff aria-hidden />
                            )}
                          </button>
                        )
                      })}
                  </div>
                  <p>{tx('pgPlateNote')}</p>
                </aside>
              </div>
            )}
            <Problem
              reason={issue ?? (stale ? 'performance_changed' : upload.error)}
            />
            <footer>
              <output>
                {tooMany
                  ? tx('pgPlateLimit', { n: available })
                  : tx('pgPlateLocal')}
              </output>
              <Button
                type="button"
                onClick={insert}
                disabled={busy || !!issue || stale || tooMany || !chosen.length}
              >
                {busy ? <Loader className="animate-spin" /> : <Layers3 />}
                {busy
                  ? tx('importing')
                  : tx('pgAddPlates', { n: chosen.length })}
              </Button>
            </footer>
          </>
        )}
      </ModalContent>
    </ModalRoot>
  )
}

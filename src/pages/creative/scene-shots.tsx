import {
  ArrowDown,
  ArrowUp,
  Clapperboard,
  CopyPlus,
  GitMerge,
  Play,
  Sparkles,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Rows3,
  ScissorsLineDashed,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Tool, useText } from './common'
import {
  describeScene,
  divide,
  duplicateScene,
  sceneCopyName,
  mergeBefore,
  moveScene,
} from './scene-tree'
import { useSession } from './session'
import { describePlacement, patchScript } from './scene-edits'
import { Organize, ordinal } from './scene-index'
import type { SceneFocus } from './scene-viewer'
import { appendShots, reorder, timecode, trim, FPS } from './timeline'

export function SceneShots({ tree, block, item }: SceneFocus) {
  const tx = useText()
  const { store, library, sharedBranch } = useSession()
  const { edit } = store.getState()
  const { episode, scene } = block
  const i = tree.blocks.indexOf(block)
  const shared = tree.blocks.reduce(
    (n, b) => n + b.items.filter((x) => x.shot.id === item.shot.id).length,
    0,
  )
  const describeShot = (field: 'title' | 'note', value: string) =>
    edit(
      (doc) => ({
        document: describePlacement(doc, item.clip.id, field, value),
      }),
      field + item.clip.id,
    )
  function insert() {
    edit((doc) => {
      const edit = appendShots(doc, [
        { title: tx('newCard', { n: doc.clips.length + 1 }) },
      ])
      const next = scene
        ? patchScript(edit.document, edit.focus!, { scene_id: scene.id })
        : edit.document
      return {
        ...edit,
        frame: item.end,
        document: {
          ...next,
          clips: reorder(next.clips, next.clips.length - 1, item.index + 1),
        },
      }
    })
  }
  const previous = tree.blocks[i - 1]
  const after = tree.blocks[i + 1]
  const first = item.index === block.items[0].index
  const canGroup = block.items.some((x) => !x.clip.locked)
  function describe(id: string, field: 'title' | 'note', value: string) {
    const text = field === 'title' ? value.trim() : value
    if (field === 'title' && !text) return
    edit(
      (doc) => ({ document: describeScene(doc, id, field, text) }),
      field + id,
    )
  }
  const newTitle = tx('episodeN', { n: tree.chapters.length + 1 })
  const divideAt = (ep?: string) =>
    edit((doc) => ({ document: divide(doc, item, ep) }))
  return (
    <div className="cs-seq-form">
      {episode && scene ? (
        <section key={scene.id}>
          <div className="cs-line">
            <strong>{tx('sceneDetails')}</strong>
            <Tool
              label={tx('sceneBack')}
              disabled={previous?.episode?.id !== episode.id}
              onClick={() => edit((doc) => moveScene(doc, block, previous))}
            >
              <ArrowUp />
            </Tool>
            <Tool
              label={tx('sceneForward')}
              disabled={after?.episode?.id !== episode.id}
              onClick={() => edit((doc) => moveScene(doc, block, after))}
            >
              <ArrowDown />
            </Tool>
            <ActionMenu>
              <ActionMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={tx('sceneArrange')}
                >
                  <MoreHorizontal />
                </Button>
              </ActionMenuTrigger>
              <ActionMenuContent align="end">
                <ActionMenuItem
                  disabled={first}
                  onSelect={() => {
                    divideAt()
                  }}
                >
                  <ScissorsLineDashed />
                  {tx('sceneCut')}
                </ActionMenuItem>
                <ActionMenuItem
                  disabled={first && previous?.episode?.id !== episode.id}
                  onSelect={() => {
                    divideAt(newTitle)
                  }}
                >
                  <Rows3 />
                  {tx('sceneEpisode')}
                </ActionMenuItem>
                <ActionMenuItem
                  disabled={!previous?.scene}
                  onSelect={() => {
                    edit((doc) => ({ document: mergeBefore(doc, block) }))
                  }}
                >
                  <GitMerge />
                  {tx('sceneJoin')}
                </ActionMenuItem>
                <ActionMenuItem
                  onSelect={() => {
                    edit((doc) =>
                      duplicateScene(
                        doc,
                        block,
                        sceneCopyName(
                          episode,
                          scene.title,
                          tx('sceneCopySuffix'),
                        ),
                      ),
                    )
                  }}
                >
                  <CopyPlus />
                  {tx('sceneDuplicate')}
                </ActionMenuItem>
              </ActionMenuContent>
            </ActionMenu>
          </div>
          <div className="cs-seq-pair">
            {(
              [
                ['chapterTitle', episode],
                ['sceneTitle', scene],
              ] as const
            ).map(([label, entry]) => (
              <Label
                className="text-xs font-normal text-fg-muted"
                key={entry.id}
                htmlFor={label}
              >
                {tx(label)}
                <Input
                  id={label}
                  key={entry.title}
                  defaultValue={entry.title}
                  maxLength={120}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing)
                      e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const el = e.currentTarget
                    if (!el.value.trim()) el.value = entry.title
                    if (el.value.trim() !== entry.title)
                      describe(entry.id, 'title', el.value)
                  }}
                />
              </Label>
            ))}
          </div>
          <Label
            className="text-xs font-normal text-fg-muted"
            htmlFor="cs-scene-direction"
          >
            {tx('sceneDescription')}
            <Textarea
              id="cs-scene-direction"
              rows={2}
              style={{ minHeight: '4.15rem', resize: 'vertical' }}
              maxLength={600}
              value={scene.note}
              placeholder={tx('sceneHint')}
              onChange={(e) => describe(scene.id, 'note', e.target.value)}
            />
          </Label>
          <small>{tx('sceneKeepAudio')}</small>
          {!sharedBranch && (
            <div className="cs-seq-quick">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  store.setState({
                    playing: false,
                    scenePane: 'sceneRuns',
                    sceneTask: { mode: 'preview', target: scene.id },
                  })
                }
              >
                <Play />
                {tx('runSample')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  store.setState({
                    playing: false,
                    scenePane: 'sceneRuns',
                    sceneTask: { mode: 'script', target: scene.id },
                  })
                }
              >
                <Sparkles />
                {tx('runAnalyze')}
              </Button>
            </div>
          )}
        </section>
      ) : (
        <section className="cs-seq-setup">
          <NotebookPen />
          <strong>{tx('sceneTitleNew')}</strong>
          <p>{tx(canGroup ? 'sceneGuide' : 'sceneGroupLock')}</p>
          {canGroup ? (
            <Organize first />
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => store.getState().setView('cut')}
            >
              <Clapperboard />
              {tx('sceneJump')}
            </Button>
          )}
        </section>
      )}
      <section key={item.clip.id}>
        <div className="cs-line">
          <strong>{tx('seqAt', { n: ordinal(item.index) })}</strong>
          <small>
            <code>
              {timecode(item.start).slice(3)} – {timecode(item.end).slice(3)}
            </code>
          </small>
          <Tool label={tx('seqAdd')} onClick={insert}>
            <Plus />
          </Tool>
        </div>
        <Label
          className="text-xs font-normal text-fg-muted"
          htmlFor="cs-placement-title"
        >
          {tx('seqExtra')}
          <Input
            id="cs-placement-title"
            key={item.shot.title}
            defaultValue={item.shot.title}
            disabled={item.clip.locked}
            maxLength={120}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing)
                e.currentTarget.blur()
            }}
            onBlur={(e) => {
              const el = e.currentTarget
              el.value = el.value.trim() || item.shot.title
              describeShot('title', el.value)
            }}
          />
        </Label>
        <Label
          className="text-xs font-normal text-fg-muted"
          htmlFor="cs-placement-note"
        >
          {tx('seqDirection')}
          <Textarea
            id="cs-placement-note"
            disabled={item.clip.locked}
            rows={2}
            style={{ minHeight: '4.15rem', resize: 'vertical' }}
            maxLength={1000}
            value={item.shot.note}
            placeholder={tx('seqDirectionHint')}
            onChange={(e) => describeShot('note', e.target.value)}
          />
        </Label>
        {shared > 1 && !item.clip.locked && (
          <small>{tx('seqShared', { n: shared })}</small>
        )}
        {item.clip.locked ? (
          <small>{tx('sceneLockHint')}</small>
        ) : (
          <Label
            className="text-xs font-normal text-fg-muted"
            htmlFor="cs-scene-length"
          >
            <span className="cs-seq-timing">
              {tx('sceneShotTime')}{' '}
              <code>
                {tx('sceneDuration', {
                  n: Number((item.clip.frames / FPS).toFixed(3)),
                })}
              </code>
            </span>
            <Input
              id="cs-scene-length"
              key={item.clip.id + '-' + item.clip.frames}
              type="number"
              inputMode="numeric"
              min={1}
              max={43200}
              defaultValue={item.clip.frames}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={(e) => {
                const value = Math.round(e.target.valueAsNumber)
                e.target.value = String(item.clip.frames)
                if (
                  !Number.isFinite(value) ||
                  value === item.clip.frames ||
                  value < 1
                )
                  return
                edit((doc) => ({
                  document: trim(
                    doc,
                    item,
                    'out',
                    value - item.clip.frames,
                    library,
                  ),
                  focus: item.clip.id,
                  frame: item.start,
                }))
              }}
            />
          </Label>
        )}
      </section>
    </div>
  )
}

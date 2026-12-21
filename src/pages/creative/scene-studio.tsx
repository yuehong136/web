import { useMemo, useState } from 'react'
import {
  Columns3,
  ListTree,
  Sparkles,
  PanelTopClose,
  PanelTopOpen,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tool, useText } from './common'
import { sceneTree } from './scene-tree'
import { SceneIndex } from './scene-index'
import { SceneViewer } from './scene-viewer'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { SceneLines } from './scene-lines'
import { SceneRuns } from './scene-runs'
import { useRunFeed } from './use-scene-runs'
import { isActive } from '@/api/creative-runs'
import { SceneLooks } from './scene-looks'
import { SceneShots } from './scene-shots'
import { useDesk, useSession, useTimeline } from './session'
import styles from './scene-studio.css?inline'

type Surface = {
  showIndex: boolean
  compact: boolean
  small?: boolean
  focus: boolean
  blocked?: boolean
  save: () => void
}
export function SceneStudio({
  showIndex,
  compact,
  small = false,
  focus,
  save,
  blocked = false,
}: Surface) {
  const tx = useText()
  const { store, caps, sharedBranch } = useSession()
  const [openFor, expand] = useState<string | null>(null)
  const pane = useDesk((s) => s.scenePane)
  const feed = useRunFeed()
  const progress = feed.data?.items.find(
    (r) =>
      isActive(r) ||
      (r.state === 'paused' && r.revision_id === store.getState().base.id),
  )
  const doc = useDesk((s) => s.doc)
  const timeline = useTimeline()
  const tree = useMemo(() => sceneTree(doc, timeline), [doc, timeline])
  const item = useDesk((s) => timeline.at(s.frame) ?? timeline.video.at(-1))
  const paused = useDesk((s) => !s.playing)
  const expanded =
    small && !focus && paused && !!item && item.clip.id === openFor
  const block = item && tree.locate.get(item.clip.id)
  const drawer = showIndex && compact && !!item
  return (
    <>
      <style>{styles}</style>
      {drawer && (
        <button
          type="button"
          className="cs-veil"
          aria-label={tx('close')}
          onClick={() => store.setState({ mobile: null })}
        />
      )}
      {showIndex && item && (
        <aside className="cs-left cs-seq-index">
          <SceneIndex tree={tree} current={block} compact={compact} />
        </aside>
      )}
      {item && block ? (
        <div
          className="cs-seq-body"
          data-expanded={expanded}
          inert={drawer || blocked}
        >
          <SceneViewer
            runs={feed.data?.items}
            tree={tree}
            item={item}
            block={block}
            focus={focus}
          />
          {!focus && (
            <aside className="cs-seq-side" aria-label={tx('sceneTabs')}>
              <div className="cs-seq-tabs">
                <SegmentedControl
                  size="sm"
                  fullWidth
                  value={pane}
                  aria-label={tx('sceneTabs')}
                  options={(
                    [
                      'sceneShots',
                      'sceneRoles',
                      'sceneLines',
                      'sceneRuns',
                    ] as const
                  )
                    .filter((v) => !sharedBranch || v !== 'sceneRuns')
                    .map((value) => ({
                      value,
                      label:
                        value === 'sceneRuns' && progress ? (
                          <span className="cs-run-now">{tx(value)}</span>
                        ) : (
                          tx(value)
                        ),
                    }))}
                  onValueChange={(scenePane) => store.setState({ scenePane })}
                />
                {small && (
                  <Tool
                    label={tx(
                      expanded ? 'sceneShowViewer' : 'sceneExpandTools',
                    )}
                    aria-expanded={expanded}
                    onClick={() => {
                      if (!expanded) store.setState({ playing: false })
                      expand(expanded ? null : item.clip.id)
                    }}
                  >
                    {expanded ? <PanelTopOpen /> : <PanelTopClose />}
                  </Tool>
                )}
              </div>
              {pane === 'sceneRuns' && !sharedBranch ? (
                <SceneRuns
                  tree={tree}
                  item={item}
                  block={block}
                  feed={feed}
                  save={save}
                />
              ) : pane === 'sceneLines' ? (
                <SceneLines tree={tree} item={item} block={block} />
              ) : pane === 'sceneRoles' ? (
                <SceneLooks tree={tree} item={item} block={block} />
              ) : (
                <SceneShots tree={tree} item={item} block={block} />
              )}
            </aside>
          )}
        </div>
      ) : (
        <section className="cs-seq-blank" inert={blocked}>
          <ListTree />
          <strong>{tx('sceneTitleNew')}</strong>
          <p>{tx('sceneBegin')}</p>
          <div className="cs-tools">
            <Button
              variant="outline"
              onClick={() => store.getState().setView('story')}
            >
              <Columns3 />
              {tx('story')}
            </Button>
            {caps.planner && (
              <Button
                onClick={() => {
                  store.getState().setView('story')
                  store.getState().inspect('agent', true)
                }}
              >
                <Sparkles />
                {tx('startAgent')}
              </Button>
            )}
          </div>
        </section>
      )}
    </>
  )
}

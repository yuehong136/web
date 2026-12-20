import type { Tree, Block } from './scene-tree'
import type { SceneRun, Unit } from '@/api/creative-runs'

export function containsText(block: Block, query: string) {
  if (!query) return true
  return [
    block.episode?.title,
    block.scene?.title,
    block.scene?.note,
    ...block.items.flatMap(({ clip, shot }) => [
      shot.title,
      shot.note,
      ...(clip.script?.lines ?? []).flatMap((l) => [l.speaker, l.text]),
    ]),
  ].some((s) => s?.toLocaleLowerCase().includes(query))
}

export function overviewOf(
  tree: Tree,
  runs: SceneRun[] = [],
  revision?: string,
) {
  // Most recent successful result for this saved revision.
  const ready = new Map<string, { run: SceneRun; unit: Unit }>()
  for (const run of runs) {
    if (
      !revision ||
      run.revision_id !== revision ||
      run.selection.mode !== 'preview'
    )
      continue
    for (const unit of run.steps)
      if (unit.state === 'ready' && !ready.has(unit.target_id))
        ready.set(unit.target_id, { run, unit })
  }
  return tree.chapters.flatMap(({ blocks }, group) =>
    blocks.map((block, ordinal) => {
      const risks = block.items.filter((item) => tree.risks.has(item.clip.id))
      const gaps = block.items.filter((item) => !item.asset)
      const lines = block.items.flatMap((item) =>
        (item.clip.script?.lines ?? []).map((line) => ({ item, line })),
      )
      const missing = lines.filter((t) => !t.line.voice)
      const editable = missing.filter((t) => !t.item.clip.locked)
      return {
        group,
        ordinal,
        block,
        risks,
        gaps,
        lines,
        missing,
        editable,
        preview: ready.get(block.id),
      }
    }),
  )
}
export type SceneCard = ReturnType<typeof overviewOf>[number]
export const overviewFilters = [
  'overviewAll',
  'overviewRisk',
  'overviewGaps',
  'overviewQuiet',
] as const
type Filter = (typeof overviewFilters)[number]
export function visibleScenes(cards: SceneCard[], filter: Filter, needle = '') {
  return cards.filter((c) => {
    if (filter === 'overviewRisk' && !c.risks.length) return false
    if (filter === 'overviewGaps' && !c.gaps.length) return false
    if (filter === 'overviewQuiet' && !c.missing.length) return false
    return containsText(c.block, needle)
  })
}
// Keep the edit order and never quietly add a neighboring or locked line.
export function overviewScope(cards: SceneCard[], selected: Set<string>) {
  const chosen = cards.filter((c) => c.block.scene && selected.has(c.block.id))
  return {
    scenes: chosen.map((c) => c.block.id),
    voice: chosen.flatMap((c) => c.editable.map((r) => r.line.id)),
  }
}

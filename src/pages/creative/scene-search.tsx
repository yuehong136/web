import type { KeyboardEvent } from 'react'
import type { DeskStore } from './desk'
import type { Cue } from '@/api/creative-script'
import { TICK } from './dialogue-clock'
import type { Block } from './scene-tree'
import type { Segment } from './timeline'

// Shot order is global, even inside an episode or a rendered scene.
export function shotNumber(query: string) {
  const shot = /^(?:第|shot|#)?\s*(\d+)\s*镜?$/i.exec(query.normalize('NFKC'))
  return shot ? Number(shot[1]) : undefined
}

export type SceneHit = {
  item: Segment
  line?: Cue
  frame: number
  text: string
  query: string
}

export function sceneHit(block: Block, query: string): SceneHit | undefined {
  const n = shotNumber(query)
  if (n !== undefined) {
    const item = block.items.find((s) => s.index + 1 === n)
    if (item)
      return { item, text: item.shot.title, frame: item.start, query: '' }
    return undefined
  }
  const matches = (s?: string) => s?.toLocaleLowerCase().includes(query)
  for (const item of block.items) {
    for (const line of item.clip.script?.lines ?? []) {
      const text = matches(line.text)
        ? line.text
        : matches(line.speaker)
          ? line.speaker + ' · ' + line.text
          : ''
      if (text)
        return {
          item,
          line,
          text,
          frame: item.start + Math.floor(line.start / TICK),
          query,
        }
    }
  }
  for (const item of block.items) {
    const text = [item.shot.title, item.shot.note].find(matches)
    if (text) return { item, text, frame: item.start, query }
  }
  const text = [
    block.scene?.title,
    block.scene?.note,
    block.episode?.title,
  ].find(matches)
  if (text) return { item: block.items[0], text, frame: block.start, query }
  return undefined
}

export function openHit(store: DeskStore, hit: SceneHit) {
  store.getState().move(hit.frame, hit.item.clip.id)
  store.setState({
    mobile: null,
    scenePane: hit.line ? 'sceneLines' : 'sceneShots',
    sceneLine: hit.line?.id ?? null,
  })
}

// Committing an IME candidate or seeing stale deferred results must not navigate.
export function confirmHit(e: KeyboardEvent<HTMLInputElement>, needle: string) {
  if (
    e.key !== 'Enter' ||
    e.nativeEvent.isComposing ||
    e.keyCode === 229 ||
    !needle ||
    needle !== e.currentTarget.value.trim().toLocaleLowerCase()
  )
    return false
  e.preventDefault()
  return true
}

// Bring a match near the end of a long line into view without injecting markup.
export function MatchText({ hit }: { hit: SceneHit }) {
  const { text, query } = hit
  const at = text.toLocaleLowerCase().indexOf(query)
  if (!query || at < 0) return text
  const left = Array.from(text.slice(0, at))
  return (
    <>
      {left.length > 4 ? '…' : ''}
      {left.slice(-4).join('')}
      <mark className="cs-hit">{text.slice(at, at + query.length)}</mark>
      {text.slice(at + query.length)}
    </>
  )
}

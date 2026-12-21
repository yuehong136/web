import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { teams } from '@/api/creative-team'
import { creative, newId } from '@/api/creative'
import type { Asset, Reference, Sound, Clip } from '@/api/creative-document'
import { addLayer, newLayer, patchLayer } from './edit-policy'
import { useDesk, useSession, useTimeline } from './session'
import {
  appendShots,
  check,
  indexCut,
  placeAudio,
  split,
  substitute,
  swapIssue,
  patchById,
  removeUse,
} from './timeline'

import { clonePlacement } from './dialogue-clock'
export const ASSET_DRAG = 'application/x-cairvo-studio-asset'
export const CLIP_DRAG = 'application/x-cairvo-studio-clip'

type Transfer =
  | { file: File; replace?: string }
  | { copy: Reference; key?: string }
  | { revision: string; name: string }
export function useImport() {
  const scope = useSession()
  const cache = useQueryClient()
  const receive = useMutation({
    retry: false,
    mutationFn: async (requests: Transfer[]) => {
      const loaded: Asset[] = []
      const contribute = async (r: Transfer) => {
        const proof = scope.team.proof()
        check(!!proof, 'checkout_expired')
        check('file' in r && !r.replace, 'team_permission')
        return teams.upload(scope.team.scope, r.file, proof)
      }
      for (const r of requests) {
        const asset = scope.sharedBranch
          ? await contribute(r)
          : 'file' in r
            ? await creative.upload(scope.pid, r.file, r.replace)
            : 'copy' in r
              ? await creative.copy(scope.pid, r.copy, r.key)
              : await creative.freeze(scope.pid, r.revision, r.name)
        if ('replace' in r && r.replace)
          await cache.resetQueries({
            queryKey: ['creative', scope.owner, 'bytes', scope.pid, r.replace],
          })
        loaded.push(asset)
        scope.assets([asset])
        scope.store.setState({ source: asset.id })
      }
      return loaded
    },
  })
  return receive
}

export function useSwapIssue(asset: Asset, from = 0, end?: number) {
  const board = useDesk((s) => s.view === 'board')
  const layer = useDesk((s) => s.doc.board.layers.find((l) => l.id === s.layer))
  const focus = useDesk((s) => s.focus)
  const target = useTimeline().positions.get(focus)
  if (board) {
    if (asset.kind !== 'image' || layer?.kind !== 'image' || !layer.visible)
      return 'invalid_source'
    if (layer.locked) return 'placement_locked'
    return layer.asset_id === asset.id ? 'same_source' : undefined
  }
  return target ? swapIssue(target, asset, from, end) : 'pick_shot'
}

export function useActions() {
  const { store, library } = useSession()
  function reveal(asset: Asset) {
    const s = store.getState()
    if (s.trial) return
    store.setState({
      source: asset.id,
      playing: false,
      right: 'source',
      mobile: null,
    })
  }
  function append(
    asset: Asset,
    track?: Sound['track'],
    at?: number,
    range?: { start: number; frames: number },
  ) {
    const { view, frame, edit, setView } = store.getState()
    if (view === 'board' && asset.kind === 'image') {
      if (
        edit((doc) => addLayer(doc, newLayer('image', { asset_id: asset.id })))
      )
        store.setState({ right: null, mobile: null })
      return
    }
    if (view === 'board') setView('cut')
    const ok = edit((doc) => {
      if (asset.kind === 'audio' || track) {
        const sound = placeAudio(
          doc.audio,
          asset,
          at ?? frame,
          track,
          range?.frames,
        )
        sound.in_frame = range?.start ?? 0
        return {
          document: { ...doc, audio: [...doc.audio, sound] },
          focus: sound.id,
          frame: sound.start,
        }
      }
      const next = appendShots(
        doc,
        [{ asset, title: asset.name, frames: range?.frames }],
        true,
      )
      if (range) {
        next.document.clips[next.document.clips.length - 1].in_frame =
          range.start
        if (asset.properties.sound)
          next.document.audio[next.document.audio.length - 1].in_frame =
            range.start
      }
      return next
    })
    if (ok) store.setState({ right: null, mobile: null })
  }
  function audition(asset: Asset, id?: string, from = 0, end?: number) {
    const s = store.getState()
    if (s.view === 'board') {
      const target = id ?? s.layer
      return s.audition('layer', (doc) => {
        const before = doc.board.layers.find((l) => l.id === target)
        check(
          asset.kind === 'image' && before?.kind === 'image' && before.visible,
          'invalid_source',
        )
        check(before.asset_id !== asset.id, 'same_source')
        return {
          document: patchLayer(doc, target, { asset_id: asset.id }),
          focus: target,
        }
      })
    }
    return s.audition('swap', (doc) => {
      const index = indexCut(doc, library)
      const target =
        index.positions.get(id ?? s.focus) ??
        (!s.focus ? index.at(s.frame) : undefined)
      check(target, 'pick_shot')
      return substitute(doc, target, asset, from, end)
    })
  }
  function cut() {
    const s = store.getState()
    s.edit((doc) => {
      const sound = doc.audio.find((a) => a.id === s.focus)
      const at = sound ?? indexCut(doc, library).at(s.frame)
      check(at, 'split_inside')
      return split(doc, at, s.frame)
    })
  }
  function remove(id?: string) {
    const s = store.getState()
    s.edit((doc) => ({
      document: removeUse(doc, id ?? (s.view === 'board' ? s.layer : s.focus)),
    }))
  }
  function lock(id: string) {
    store.getState().edit((doc) => {
      const item =
        doc.clips.find((c) => c.id === id) ?? doc.audio.find((a) => a.id === id)
      if (item) {
        const patch = { locked: !item.locked }
        return {
          document:
            'track' in item
              ? { ...doc, audio: patchById(doc.audio, id, patch) }
              : { ...doc, clips: patchById(doc.clips, id, patch) },
          focus: id,
        }
      }
      const layer = doc.board.layers.find((l) => l.id === id)
      check(layer, 'pick_shot')
      return {
        document: patchLayer(doc, id, { locked: !layer.locked }),
        focus: id,
      }
    })
  }
  function duplicate(item: Clip | Sound) {
    store.getState().edit((doc) => {
      const id = newId()
      if ('track' in item) {
        const sound = {
          ...item,
          id,
          locked: false,
          start: item.start + item.frames,
        }
        return {
          document: { ...doc, audio: [...doc.audio, sound] },
          focus: id,
          frame: sound.start,
        }
      }
      const clips = doc.clips.slice()
      clips.splice(
        clips.findIndex((c) => c.id === item.id) + 1,
        0,
        clonePlacement(item, id),
      )
      const next = { ...doc, clips }
      return {
        document: next,
        focus: id,
        frame: indexCut(next, library).positions.get(id)?.start,
      }
    })
  }
  return { reveal, append, audition, cut, remove, lock, duplicate }
}

export function useFiles() {
  const [over, setOver] = useState(false)
  const transfer = useImport()
  function add(files: FileList | null, replace?: string) {
    setOver(false)
    if (!files?.length || transfer.isPending) return
    transfer.mutate(Array.from(files).map((file) => ({ file, replace })))
  }
  return { over, setOver, transfer, add }
}

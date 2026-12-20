import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type {
  ArtworkDetail,
  ArtworkSupport,
  VersionInfo,
  VersionSource,
} from '@/api/image-artworks'
import { ROUTES } from '@/constants'
import {
  useVersion,
  useVersionRender,
  useVersions,
  useWorkCommand,
} from '@/hooks/use-artwork-request'
import type { ComparePair } from '@/pages/images/artwork-compare'
import { useStudioDraft } from '@/pages/images/use-studio-draft'
import { useVersionGuard } from '@/pages/images/use-version-guard'
import type { Drawing } from '@/pages/images/use-drawing'
import type { Handoff } from '@/pages/images/version-view'
import { ns } from '@/pages/images/work-feedback'

export function useVersionStudio(
  work: ArtworkDetail,
  drawing: Drawing,
  support: ArtworkSupport,
  initial?: string,
  initialDraft?: string,
  initialEdit?: { edit_id: string; task_id?: string },
) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const timeline = useVersions(work)
  // A refetch can move the primary pointer in another tab. Keep the open
  // version and its unsaved edits stable until an explicit selection.
  const preferred =
    work.primary_version_id ??
    work.cover_version_id ??
    work.versions.items[0]?.id
  const [picked, setPicked] = useState<string | undefined>(initial ?? preferred)
  const id = picked ?? preferred
  const current = useVersion(work.id, id)
  const version = current.data
  const selected =
    timeline.items.find((row) => row.id === id) ??
    work.versions.items.find((row) => row.id === id)
  const [edits, setEdits] = useState<
    | { base: string; file?: string; edit_id?: string; task_id?: string }
    | undefined
  >(
    initial && initialEdit && support.edits && support.write
      ? { base: initial, ...initialEdit }
      : undefined,
  )
  const [pair, compare] = useState<ComparePair>()
  const [comparing, setComparing] = useState(false)
  const [removing, setRemoving] = useState<'version' | 'work'>()
  const [notice, setNotice] = useState('')
  const [title, rename] = useState<string>()
  const [failure, showError] = useState<unknown>()
  const command = useWorkCommand(work.id)
  const deliver = useVersionRender(work.id)
  const [submitting, setSubmitting] = useState(false)
  const lock = useRef(false)
  const layers =
    version?.output.kind === 'layers' && support.compose
      ? version.output
      : undefined
  const draft = useStudioDraft(
    work.id,
    id ?? '',
    layers,
    !!(
      support.layouts &&
      support.write &&
      support.compose &&
      id &&
      (version?.output.kind === 'flat' || layers)
    ),
    id === initial ? initialDraft : undefined,
  )
  const { state } = draft
  const { dirty } = state
  const isBusy =
    command.isPending || deliver.isPending || draft.busy || submitting
  const leave = useVersionGuard(
    (draft.enabled ? draft.unsynced : dirty) ||
      submitting ||
      (title !== undefined && title !== work.title),
  )
  useEffect(() => {
    if (
      id &&
      !selected &&
      timeline.hasNextPage &&
      !timeline.isFetching &&
      !timeline.isError
    )
      void timeline.fetchNextPage()
  }, [id, selected, timeline])
  const allowed: Handoff[] = []
  if (support.write && drawing.models.length && !drawing.disabled) {
    if (
      version?.output.kind === 'flat' ||
      (version?.output.kind === 'layers' &&
        (support.compose || selected?.file_id))
    ) {
      if (drawing.models.some((m) => m.image_generation.max_references !== 0))
        allowed.push('base')
      if (drawing.limits.masked > 0) allowed.push('mask')
      if (
        drawing.refs.length < drawing.max &&
        !drawing.refs.includes(selected?.file_id ?? '')
      )
        allowed.push('reference')
      if (drawing.models.some((m) => m.image_generation.layer_limits))
        allowed.push('split')
    }
    allowed.push('root')
  }

  const close = () => drawing.studio.open(undefined)
  const guard = (action: () => void) => {
    if (isBusy || lock.current) return
    leave.request(action)
  }
  const perform = async (action: () => Promise<void>) => {
    if (lock.current || isBusy) return
    lock.current = true
    showError(undefined)
    setNotice('')
    try {
      await action()
    } catch (error) {
      showError(error)
    } finally {
      lock.current = false
    }
  }
  const file = async (row: VersionInfo): Promise<string> => {
    if (row.file_id) return row.file_id
    return deliver.mutateAsync({ id: row.id, purpose: 'export' })
  }
  const enterEdits = () => {
    if (
      !selected ||
      selected.kind === 'files' ||
      dirty ||
      draft.unsynced ||
      !support.edits ||
      !support.write
    )
      return
    void perform(async () => {
      const source = await file(selected)
      setEdits({ base: selected.id, file: source })
    })
  }
  const exitEdits = (next?: string) =>
    guard(() => {
      setEdits(undefined)
      if (next) setPicked(next)
    })
  const choose = (next: string, row?: VersionInfo) => {
    if (comparing && selected) {
      const right =
        row ??
        timeline.items.find((v) => v.id === next) ??
        work.versions.items.find((v) => v.id === next)
      if (!right || right.id === selected.id || right.kind === 'files') return
      void perform(async () => {
        const left = await file(selected)
        const other = await file(right)
        const side = (row: VersionInfo, file_id: string) => ({
          id: file_id,
          label: 'V' + row.number,
          origin: { artwork_id: work.id, version_id: row.id, file_id },
        })
        compare([side(selected, left), side(right, other)])
        setComparing(false)
      })
    } else if (next !== id)
      guard(() => {
        rename(undefined)
        setPicked(next)
        showError(undefined)
        setNotice('')
      })
  }
  const handoff = (action: Handoff) => {
    if (!allowed.includes(action) || dirty || title !== undefined) return
    if (action === 'root') {
      close()
      drawing.newRoot(work.id)
      return
    }
    if (!selected) return
    void perform(async () => {
      const file_id = await file(selected)
      const source: VersionSource = {
        artwork_id: work.id,
        version_id: selected.id,
        file_id,
      }
      close()
      drawing.studio.setLibrary(false)
      if (action === 'mask') await drawing.select(file_id, true, source)
      else if (action === 'reference') drawing.add([file_id], source)
      else drawing.branch(source, action === 'split')
    })
  }
  const save = () => {
    const output = state.history?.current
    if (
      !id ||
      !output ||
      !dirty ||
      draft.unsynced ||
      !support.compose ||
      title !== undefined
    )
      return
    void perform(async () => {
      const next = await command.mutateAsync({ kind: 'compose', id, output })
      setPicked(next)
      setNotice(t(ns + 'saved'))
    })
  }
  const patched = (changes: {
    title?: string
    primary_version_id?: string | null
  }) => command.mutateAsync({ kind: 'patch', revision: work.revision, changes })
  const saveTitle = () =>
    void perform(async () => {
      if (title?.trim()) await patched({ title: title.trim() })
      rename(undefined)
    })
  const pin = () =>
    void perform(async () => {
      if (!selected || dirty) return
      const clear = work.primary_version_id === selected.id
      if (!clear) await file(selected)
      await patched({ primary_version_id: clear ? null : selected.id })
      setPicked(selected.id)
      setNotice(t(ns + (clear ? 'unpinned' : 'pinned')))
    })
  const favorite = () =>
    void perform(async () => {
      if (selected)
        await command.mutateAsync({
          kind: 'favorite',
          id: selected.id,
          wanted: !selected.favorite,
        })
    })
  const render = (video = false) =>
    void perform(async () => {
      if (!selected || dirty) return
      const result = await deliver.mutateAsync({
        id: selected.id,
        purpose: video ? 'video_frame' : 'export',
        download: !video,
      })
      if (video) void navigate(ROUTES.VIDEOS + '?frame=' + result)
      else setNotice(t(ns + 'exported'))
    })
  const remove = (revision: number) =>
    void perform(async () => {
      if (!removing) return
      const deleting = removing === 'version' ? id : undefined
      if (removing === 'version' && !deleting) return
      await command.mutateAsync({ kind: 'remove', id: deleting, revision })
      setRemoving(undefined)
      if (!deleting) close()
      else {
        setPicked(undefined)
        setNotice(t(ns + 'removed'))
      }
    })
  const askRemove = (kind: 'version' | 'work' | undefined) => {
    showError(undefined)
    setRemoving(kind)
  }
  return {
    support,
    edits,
    enterEdits,
    exitEdits,
    openTemplateDraft: (base: string, draftId: string) =>
      drawing.studio.open({
        artwork_id: work.id,
        version_id: base,
        draft_id: draftId,
      }),
    work,
    current,
    id,
    selected,
    timeline,
    version,
    state,
    draft,
    setSubmitting,
    dirty,
    isBusy,
    pair,
    compare,
    comparing,
    setComparing,
    leave,
    notice,
    title,
    rename,
    failure,
    removing,
    allowed,
    layers,
    choose,
    handoff,
    saveTitle,
    save,
    pin,
    favorite,
    render,
    remove,
    askRemove,
    rendering: deliver.isPending,
    requestClose: () => guard(close),
  }
}
export type Studio = ReturnType<typeof useVersionStudio>

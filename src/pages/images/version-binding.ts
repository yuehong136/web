import type { ArtworkContext, VersionSource } from '@/api/image-artworks'
import type { ImageBatch } from '@/api/image-generations'
import type { Draft } from '@/pages/images/draft'

export type Binding = {
  parent?: VersionSource
  root?: string
  references?: Record<string, string>
}

export function sourceOf(
  batch: ImageBatch,
  index: number,
): VersionSource | undefined {
  const link = batch.artwork
  if (
    !link ||
    link.link_state !== 'ready' ||
    batch.params.layer_decomposition ||
    !link.version_ids[index] ||
    !batch.images[index]
  )
    return
  return {
    artwork_id: link.id,
    version_id: link.version_ids[index],
    file_id: batch.images[index].id,
  }
}

export function updatedBinding(binding: Binding, ids: string[]): Binding {
  const parent = binding.parent?.file_id === ids[0] ? binding.parent : undefined
  const references = { ...binding.references }
  if (binding.parent && !parent)
    references[binding.parent.file_id] = binding.parent.version_id
  return {
    parent,
    root: binding.root,
    references: Object.fromEntries(
      Object.entries(references).filter(([file]) => ids.includes(file)),
    ),
  }
}

export function versionContext(binding: Binding, draft: Draft): ArtworkContext {
  const { parent, root, references } = updatedBinding(binding, draft.image_ids)
  const operation = draft.mask_file_id
    ? 'mask'
    : draft.params.layer_decomposition === true
      ? 'split'
      : draft.image_ids.length && (parent || !references?.[draft.image_ids[0]])
        ? 'edit'
        : 'generate'
  return {
    schema_version: 1,
    artwork_id: parent?.artwork_id ?? root ?? null,
    parent_version_id: parent?.version_id ?? null,
    operation,
    inputs: draft.image_ids.map((file_id, index) => {
      const base = index === 0 && operation !== 'generate'
      return {
        file_id,
        role: base ? 'base' : 'reference',
        version_id: base
          ? (parent?.version_id ?? null)
          : (references?.[file_id] ?? null),
      }
    }),
  }
}

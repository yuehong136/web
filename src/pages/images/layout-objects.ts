import type { BoardId, DraftState, TemplateField } from '@/api/image-layouts'

export function immovable(live: DraftState, id: string) {
  return (
    live.locked.includes(id) ||
    live.template?.fields.some((f) => f.layer_id === id && !f.movable) === true
  )
}
export function fieldValue(field: TemplateField, board: BoardId) {
  return field.overrides[board] ?? field.caption.value
}
export function layoutObjects(live: DraftState, board: BoardId) {
  const items =
    live.output?.layers.filter(
      (layer) => layer.z_index && layer.visible && layer.opacity,
    ) ?? []
  const fields = live.template?.fields ?? []
  const layers = items.map((layer) => {
    const field = fields.find((f) => f.layer_id === layer.layer_id)
    return {
      layer_id: layer.layer_id,
      text: field ? fieldValue(field, board) : layer.text?.value,
    }
  })
  return [
    ...layers,
    ...fields
      .filter((f) => f.added)
      .map((f) => ({ layer_id: f.layer_id, text: fieldValue(f, board) })),
  ]
}

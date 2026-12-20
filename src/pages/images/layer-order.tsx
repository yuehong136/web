import type { ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { RasterLayer } from '@/api/image-artworks'
import type { LayerState } from '@/pages/images/layer-history'
import { ns } from '@/pages/images/work-feedback'

export function LayerOrder({
  layers,
  state,
  locked,
  sorting,
  children,
}: {
  layers: RasterLayer[]
  state: LayerState
  locked: boolean
  sorting: (active: boolean) => void
  children: ReactNode
}) {
  const { t } = useTranslation()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )
  const items = layers
    .filter((layer) => layer.z_index)
    .map((layer) => layer.layer_id)
  if (items.length < 2) return children
  const position = (id: string) =>
    t(ns + 'orderPosition', {
      position: items.indexOf(id) + 1,
      total: items.length,
    })
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        screenReaderInstructions: { draggable: t(ns + 'orderKeys') },
        announcements: {
          onDragStart: ({ active }) => position(String(active.id)),
          onDragOver: ({ over }) =>
            over ? position(String(over.id)) : undefined,
          onDragEnd: ({ over }) =>
            over ? position(String(over.id)) : t(ns + 'orderCanceled'),
          onDragCancel: () => t(ns + 'orderCanceled'),
        },
      }}
      onDragStart={() => sorting(true)}
      onDragCancel={() => sorting(false)}
      onDragEnd={({ active, over }) => {
        sorting(false)
        if (locked || !over || over.id === active.id) return
        const id = String(active.id)
        state.edit({ type: 'place', id, over: String(over.id) })
        state.select(id)
      }}
    >
      <SortableContext
        items={items}
        strategy={rectSortingStrategy}
        disabled={locked}
      >
        {children}
      </SortableContext>
    </DndContext>
  )
}

export function SortableLayer({
  id,
  label,
  selected,
  visible,
  locked,
  children,
}: {
  id: string
  label: string
  selected: boolean
  visible: boolean
  locked: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const {
    setNodeRef,
    setActivatorNodeRef,
    isDragging,
    transform,
    transition,
    attributes,
    listeners,
  } = useSortable({ id, disabled: locked })
  const hint = t(ns + 'reorder', { layer: label })
  return (
    <div
      className="work-layer"
      data-active={selected}
      data-visible={visible}
      data-dragging={isDragging}
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
    >
      <Button
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        type="button"
        className="work-grip"
        size="icon-sm"
        variant="ghost"
        title={hint}
        aria-label={hint}
        aria-roledescription={t(ns + 'layerList')}
        disabled={locked}
      >
        <GripVertical />
      </Button>
      {children}
    </div>
  )
}

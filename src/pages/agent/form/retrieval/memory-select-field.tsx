import { ModelIdentity } from '@/components/models/model-identity'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { MultiSelectWithSearch } from '@/components/ui/multi-select-with-search'
import { useAllMemoryList } from '@/hooks/use-memory-list'
import type { Memory } from '@/types/memory'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

function embeddingSpace(memory?: Memory) {
  // A registered model ID is not necessarily a space ID. Only use that
  // exact ID when talking to an older server without space metadata.
  if (memory?.embedding_space) return `space:${memory.embedding_space}`
  return memory?.embd_id ? `model:${memory.embd_id}` : undefined
}

type MemorySelectFieldProps = {
  name?: string
  label?: string
}

export function MemorySelectField({
  name = 'memory_ids',
  label,
}: MemorySelectFieldProps) {
  const { t } = useTranslation()
  const form = useFormContext()
  const memoryQuery = useAllMemoryList()

  const watched = useWatch({ control: form.control, name })
  const ids: string[] = Array.isArray(watched) ? watched : []
  const memories = memoryQuery.data?.memory_list ?? []
  const byId = new Map(memories.map((memory) => [memory.id, memory]))
  const selected = new Set(ids)
  const spaces = new Set(ids.map((id) => embeddingSpace(byId.get(id))))
  const conflict = spaces.has(undefined) || spaces.size > 1

  // A saved selection may predate this constraint. Never drop IDs from the
  // draft or prevent the user from removing a conflicting selection.
  const options = memories.map((item) => ({
    label: item.name,
    value: item.id,
    icon: (
      <EntityAvatar
        name={item.name}
        seed={item.id}
        src={item.avatar}
        size="md"
      />
    ),
    description: item.embd_id && (
      <ModelIdentity reference={item.embd_id} showLogo={false} />
    ),
    disabled:
      !selected.has(item.id) &&
      (conflict || (spaces.size > 0 && !spaces.has(embeddingSpace(item)))),
  }))

  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label || t('flow.memories', 'Memories')}</FormLabel>
          <FormControl>
            <MultiSelectWithSearch
              options={options}
              value={ids}
              onChange={field.onChange}
              placeholder={t('flow.selectMemories', 'Select memories')}
              allowClear
            />
          </FormControl>
          <FormDescription>
            {conflict && !memoryQuery.isPending
              ? t('flow.memoryEmbeddingConflict')
              : t('flow.memoryEmbeddingRule')}
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

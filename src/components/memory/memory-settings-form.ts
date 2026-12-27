import { z } from 'zod'
import type { TFunction } from 'i18next'
import type { UseFormReturn } from 'react-hook-form'
import { rebaseEdits } from '@/lib/rebase-edits'
import type { Memory } from '@/types/memory'

export const getMemorySettingsSchema = (t: TFunction) =>
  z.object({
    name: z.string().trim().min(1, t('memory.validation.nameRequired')),
    description: z.string(),
    avatar: z.string(),
    memory_type: z
      .array(z.string())
      .min(1, t('memory.validation.memoryTypeRequired'))
      .refine((types) => types.includes('raw'), {
        message: t('memory.validation.rawRequired'),
      }),
    permissions: z.enum(['me', 'team']),
    embd_id: z.string().min(1, t('memory.validation.selectEmbeddingRequired')),
    llm_id: z.string().min(1, t('memory.validation.selectLlmRequired')),
    memory_size: z.number().min(1048576).max(104857600),
    forgetting_policy: z.enum(['FIFO', 'LRU']),
    temperature: z.number().min(0).max(1),
    system_prompt: z.string(),
    user_prompt: z.string(),
  })

export type MemorySettingsValues = z.infer<
  ReturnType<typeof getMemorySettingsSchema>
>

/** Older workspaces may omit or duplicate the mandatory source type. */
export function selectedMemoryTypes(types: readonly string[] = []) {
  return Array.from(new Set(['raw', ...types]))
}

export function getMemorySettingsValues(config?: Memory): MemorySettingsValues {
  return {
    name: config?.name ?? '',
    description: config?.description ?? '',
    avatar: config?.avatar ?? '',
    memory_type: selectedMemoryTypes(config?.memory_type),
    permissions: config?.permissions ?? 'me',
    embd_id: config?.embd_id ?? '',
    llm_id: config?.llm_id ?? '',
    memory_size: config?.memory_size ?? 5242880,
    forgetting_policy: config?.forgetting_policy ?? 'FIFO',
    temperature: config?.temperature ?? 0.7,
    system_prompt: config?.system_prompt ?? '',
    user_prompt: config?.user_prompt ?? '',
  }
}

/** Takes over what is stored now, except where the form was edited since `base`. */
export function followSavedSettings(
  form: UseFormReturn<MemorySettingsValues>,
  base: MemorySettingsValues,
  saved: Memory,
  keep?: Parameters<typeof form.reset>[1],
) {
  const next = getMemorySettingsValues(saved)
  const latest = rebaseEdits(form.getValues(), base, next)
  form.reset(next, keep)
  form.reset(latest, { ...keep, keepDefaultValues: true })
}

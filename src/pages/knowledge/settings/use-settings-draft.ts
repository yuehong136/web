import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { rebaseEdits } from '@/lib/rebase-edits'
import type {
  KnowledgeSettingsFormData,
  KnowledgeSettingsFormInput,
} from '@/types/knowledge-form'
import {
  buildKnowledgeSettingsFormValues,
  hasSettingsChanges,
  type KnowledgeBaseWithPipeline,
} from './knowledge-settings-form-values'

type Values = KnowledgeSettingsFormData

/**
 * Keeps the settings form and the saved knowledge base apart: the form follows
 * the server until it is edited, a refetch updates only what was not touched,
 * and `dirty` says whether saving would change anything. Several controls set
 * their value without marking the form dirty, so its own flag is no help.
 */
export function useSettingsDraft(
  form: UseFormReturn<KnowledgeSettingsFormInput, unknown, Values>,
  knowledgeBase: KnowledgeBaseWithPipeline | null | undefined,
) {
  const id = knowledgeBase?.id
  const loaded = useMemo(
    () =>
      knowledgeBase
        ? buildKnowledgeSettingsFormValues(knowledgeBase, (value) => value)
        : null,
    [knowledgeBase],
  )
  // What was just saved counts at once, before it has been read back.
  const [submitted, setSubmitted] = useState<{
    over: Values | null
    values: Values
  } | null>(null)
  const saved = submitted?.over === loaded ? submitted.values : loaded

  /** The saved values the form was last brought up to date with. */
  const applied = useRef<{ id?: string; values: Values } | null>(null)
  useEffect(() => {
    if (!saved) return
    const previous = applied.current
    applied.current = { id, values: saved }
    if (previous?.id !== id || !previous) form.reset(saved)
    else if (previous.values !== saved)
      form.reset(rebaseEdits(form.getValues(), previous.values, saved), {
        keepErrors: true,
        keepIsSubmitted: true,
        keepTouched: true,
      })
  }, [form, id, saved])

  const subscribe = useCallback(
    (notify: () => void) =>
      form.subscribe({ formState: { values: true }, callback: notify }),
    [form],
  )
  const dirty = useSyncExternalStore(
    subscribe,
    // Before the first reset the form still holds its defaults.
    () =>
      saved !== null &&
      applied.current?.id === id &&
      hasSettingsChanges(form.getValues(), saved),
  )

  return {
    saved,
    dirty,
    /** The user may have gone on typing while these were being saved. */
    markSaved: (values: Values) => {
      applied.current = { id, values }
      setSubmitted({ over: loaded, values })
    },
    discard: () => {
      if (saved) form.reset(saved)
    },
  }
}

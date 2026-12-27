import { useState } from 'react'
import { v4 as uuid } from 'uuid'
import { APIError } from '@/api/client'
import { memoryAPI } from '@/api/memory'
import {
  memoryOperationNeedsPolling,
  memoryOperationReady,
} from '@/lib/memory-operation'
import type {
  MemoryEntry,
  MemoryRevisionCommand,
} from '@/types/memory-revisions'
import {
  isKnownMemoryRejection,
  useMemoryCommand,
  useMemoryOperation,
} from './use-memory-revisions'

export type MemoryEditKind = 'edit' | 'undo' | 'restore'

interface Receipt {
  operationId: string
  kind: MemoryEditKind
  /** The version the change was made to. */
  base: number
  /** What the entry said before, for taking the change back. */
  before: string
  content: string
}

/**
 * Changes the text of one managed entry in a single action. The service first
 * checks this exact version and text without writing anything, then the same
 * change is committed against that version. A change made elsewhere in between
 * is refused by the service and never overwritten.
 */
export function useMemoryEdit(
  memoryId: string,
  entry: MemoryEntry | null | undefined,
) {
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [problem, setProblem] = useState<'conflict' | 'failed' | null>(null)
  // What is typed, and the saved text it was started from. Null follows the
  // saved text, also when it changes elsewhere.
  const [typed, setTyped] = useState<{
    text: string
    from: string | null
  } | null>(null)
  const command = useMemoryCommand(memoryId, (input: MemoryRevisionCommand) =>
    memoryAPI.revision.revise(memoryId, entry!.entry_id, input),
  )
  // Reads only: following a change never moves it along.
  const operation = useMemoryOperation(
    memoryId,
    receipt?.operationId ?? '',
    true,
  )
  const ready = memoryOperationReady(operation.data)
  const dropped =
    !!operation.data && !ready && !memoryOperationNeedsPolling(operation.data)
  // Ready is not enough for the next change: it needs the new version read.
  const applied = !!receipt && ready && entry?.current_revision !== receipt.base
  const settled = !receipt || applied || dropped
  const before = entry?.current.content ?? null
  if (typed && typed.text === (before ?? '')) setTyped(null)
  const available =
    entry?.state === 'active' &&
    before !== null &&
    settled &&
    !command.isPending

  const save = async (
    content: string,
    reason: string,
    kind: MemoryEditKind = 'edit',
  ): Promise<boolean> => {
    if (!available || !content.trim() || content === before) return false
    const change = {
      expected_revision: entry.current_revision,
      content,
      reason,
    }
    const operationId = `memory-${uuid()}`
    setProblem(null)
    setReceipt(null)
    let sent = false
    try {
      await command.mutateAsync({
        ...change,
        operation_id: `memory-${uuid()}`,
        dry_run: true,
      })
      sent = true
      await command.mutateAsync({
        ...change,
        operation_id: operationId,
        dry_run: false,
      })
    } catch (error) {
      const refused = isKnownMemoryRejection(error)
      if (refused || !sent) {
        const changed =
          refused && error instanceof APIError && error.status === 409
        setProblem(changed ? 'conflict' : 'failed')
        return false
      }
      // The answer got lost, the change may not have: follow this operation
      // and send no other until it is known what became of it.
    }
    setReceipt({
      operationId,
      kind,
      base: change.expected_revision,
      before,
      content,
    })
    return true
  }

  return {
    draft: typed?.text ?? null,
    setDraft: (text: string | null) =>
      setTyped((current) =>
        text === null ? null : { text, from: current?.from ?? before },
      ),
    /**
     * The saved text is no longer the one the draft was started from. A save
     * replaces the version that is on screen, so this has to be shown with it.
     */
    moved: !!typed && typed.from !== before,
    save,
    available,
    saving: command.isPending,
    receipt,
    /** The change is in place, and nobody has replaced it since. */
    applied: applied && before === receipt.content,
    /** Sent, and what became of it is not known yet. */
    waiting: !settled,
    unclear: !settled && (operation.isError || (!!operation.data && !ready)),
    problem: dropped ? ('failed' as const) : problem,
    dismissProblem: () => {
      setProblem(null)
      if (dropped) setReceipt(null)
    },
  }
}

export type MemoryEdit = ReturnType<typeof useMemoryEdit>

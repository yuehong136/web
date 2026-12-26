import type { StoreApi } from 'zustand/vanilla'
import type { BeginQuery } from '../../types'

/** What a reader has filled in so far, by question. */
export type UnsentAnswers = Record<string, unknown>

/**
 * The answers are kept with the very request that waits for them, so that a
 * panel can be closed and opened again. A file may finish uploading meanwhile.
 * The conversation lets go of the request once it is answered or a new run
 * starts, and of itself when the reader leaves; the answers go with it, and
 * no other message, agent or account ever finds them.
 */
export const unsentAnswers = new WeakMap<
  BeginQuery[],
  StoreApi<UnsentAnswers>
>()

/** Forms sent a moment ago, whose place their answers are about to take. */
export const sentAnswers = new WeakSet<BeginQuery[]>()

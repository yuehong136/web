import { APIError } from '@/api/client-types'
import {
  runsAPI,
  type RunCommandBinding,
  type RunCommandBody,
} from '@/api/runs'
import type { Reservation, RunResult } from './contract.generated'

export type CommandAPI = Pick<
  typeof runsAPI,
  'ticket' | 'reserve' | 'deliver' | 'receipt'
>

/** Only the id is certain: the reply may have been lost and looked up later. */
export interface Delivered {
  runId: string
  run?: RunResult['run']
}

/**
 * Nobody knows yet whether the server has accepted this. The same command may
 * go on asking; a new one could do the work twice.
 */
export class UnconfirmedCommand extends Error {
  constructor() {
    super('The outcome of this command is not known yet')
    this.name = 'UnconfirmedCommand'
  }
}

const isAbort = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError'

/** A refusal is an answer. Anything else may hide one that was given. */
export function isUncertain(error: unknown): boolean {
  if (isAbort(error)) return false
  if (!(error instanceof APIError)) return true
  return (
    error.code === 'RUN_CONTROL_PLANE_UNAVAILABLE' ||
    [
      'HTTP_ERROR',
      'NETWORK_ERROR',
      'TIMEOUT',
      'UNKNOWN_ERROR',
      'INVALID_RESPONSE',
    ].includes(error.code)
  )
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** About a minute altogether, then the person hears that it is still open. */
const PAUSES = [400, 1000, 2000, 4000, 8000, 15000, 15000, 15000]

/**
 * One thing that a person asked for once.
 *
 * It takes a request key first and delivers under that key. When a reply is
 * lost it asks what became of the key and only repeats the very same request,
 * which the server answers from what it has already done.
 */
export class RunCommand {
  private reserved?: Reservation
  private sent = false
  private done?: Delivered

  constructor(
    private readonly path: string,
    private readonly binding: RunCommandBinding,
    private readonly body: RunCommandBody,
    private readonly api: CommandAPI = runsAPI,
    private readonly pause: (ms: number) => Promise<void> = wait,
  ) {}

  /** Whether giving up on this command could leave something behind. */
  get mayHaveHappened(): boolean {
    return this.sent && !this.done
  }

  /** Call it again after `UnconfirmedCommand` to go on asking. */
  async run(): Promise<Delivered> {
    if (this.done) return this.done
    const { request_key, request_ref } = await this.key()
    for (const ms of [0, ...PAUSES]) {
      if (ms) await this.pause(ms)
      const found = this.sent ? await this.lookUp(request_ref) : 'deliver'
      if (found === 'unknown') continue
      if (typeof found === 'object') return (this.done = found)
      this.sent = true
      try {
        const { run } = await this.api.deliver(
          this.path,
          request_key,
          this.body,
        )
        return (this.done = { runId: run.id, run })
      } catch (error) {
        if (!isUncertain(error)) {
          if (!isAbort(error)) this.sent = false
          throw error
        }
      }
    }
    throw new UnconfirmedCommand()
  }

  /** Nothing has happened before the delivery, so this part may be repeated. */
  private async key(): Promise<Reservation & { request_key: string }> {
    const isReady = (
      value?: Reservation,
    ): value is Reservation & { request_key: string } =>
      Boolean(value?.request_key)
    if (isReady(this.reserved)) return this.reserved
    let ticket: string | undefined
    for (let attempt = 0; ; attempt += 1) {
      try {
        ticket ??= (await this.api.ticket()).reservation
        this.reserved = await this.api.reserve(ticket, this.binding)
        if (isReady(this.reserved)) return this.reserved
        throw new APIError(200, 'INVALID_RESPONSE', 'No request key')
      } catch (error) {
        if (!isUncertain(error) || attempt === 2) throw error
        await this.pause(PAUSES[attempt])
      }
    }
  }

  private async lookUp(
    ref: string,
  ): Promise<Delivered | 'deliver' | 'unknown'> {
    try {
      const receipt = await this.api.receipt(ref, this.binding.operation)
      if (receipt.next_action === 'recover_original') return 'deliver'
      if (receipt.next_action === 'observe') {
        const own = 'run_id' in this.binding ? this.binding.run_id : null
        const runId = receipt.run_id ?? own
        return runId ? { runId } : 'unknown'
      }
    } catch (error) {
      if (isUncertain(error)) return 'unknown'
      throw error
    }
    // Sealed without having been used: it will never happen under this key.
    this.sent = false
    throw new APIError(410, 'REQUEST_KEY_CLOSED', 'The request was not used')
  }
}

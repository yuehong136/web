import type {
  ActionView,
  RunEntry,
  RunEventEnvelope,
  RunStatus,
  TargetView,
  Waiting,
} from '@/lib/runs/contract.generated'

const NOW = '2026-12-25T08:00:00+00:00'
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
const refused = (status: number, code: string, details = {}) =>
  json(status, { error: { code, message: 'x', trace_id: 't', details } })

interface Run {
  id: string
  text: string
  agent: string
  status: RunStatus
  waiting: Waiting | null
  events: RunEventEnvelope[]
  actions: ActionView[]
}

const STATUS: Record<string, RunStatus> = {
  'run.accepted': 'accepted',
  'run.queued': 'queued',
  'run.started': 'running',
  'interaction.required': 'waiting_input',
  'interaction.submitted': 'queued',
  'run.cancel_requested': 'cancel_requested',
  'run.completed': 'completed',
  'run.failed': 'failed',
  'run.interrupted': 'interrupted',
  'run.cancelled': 'cancelled',
}
const ENDED = ['completed', 'failed', 'interrupted', 'cancelled']

export const FORM: Waiting = {
  interaction_id: 'wait1',
  revision: 1,
  expires_at: '2026-12-25T09:00:00+00:00',
  forms: {
    'UserFillUp:1': {
      who: { type: 'line', optional: false },
      days: { type: 'number', optional: false },
      note: { type: 'paragraph', optional: true },
      urgent: { type: 'boolean', optional: false },
    },
  },
}

/**
 * The part of the protocol that the page relies on: one key does one thing,
 * a repeated request gets the first answer, and events have numbers.
 */
export class RunServer {
  readonly runs = new Map<string, Run>()
  readonly requests: { method: string; path: string; body: unknown }[] = []
  target: Partial<TargetView> = { available: true, revision: 'v1' }
  signedOut = false
  /** The next replies to these commands are lost after they took effect. */
  lose = 0
  private readonly keys = new Map<
    string,
    { operation: string; run_id?: string; done?: Response }
  >()
  private readonly streams = new Map<
    string,
    Set<ReadableStreamDefaultController<Uint8Array>>
  >()
  private made = 0

  run(id: string): Run {
    const run = this.runs.get(id)
    if (!run) throw new Error(`No run ${id}`)
    return run
  }

  count(method: string, part: string): number {
    return this.requests.filter(
      (one) => one.method === method && one.path.includes(part),
    ).length
  }

  create(text = 'Hello', agent = 'a1'): string {
    const id = `run${this.runs.size + 1}`
    this.runs.set(id, {
      id,
      text,
      agent,
      status: 'accepted',
      waiting: null,
      events: [],
      actions: [],
    })
    this.write(id, 'run.accepted', {
      operation: 'message',
      target_type: 'multirag.canvas',
      mode: 'published',
    })
    this.write(id, 'run.queued')
    return id
  }

  write(id: string, type: string, data: RunEventEnvelope['data'] = {}): void {
    const run = this.run(id)
    const seq = run.events.length + 1
    const event: RunEventEnvelope = {
      v: 2,
      event_id: `${id}-${seq}`,
      run_id: id,
      thread_id: 'thread',
      turn_id: 'turn',
      created_at: NOW,
      seq,
      type,
      data,
    }
    run.events.push(event)
    run.status = STATUS[type] ?? run.status
    run.waiting =
      type === 'interaction.required' ? (data as unknown as Waiting) : null
    const frame = new TextEncoder().encode(
      `id: ${seq}\nevent: ${type}\ndata: ${JSON.stringify(event)}\n\n`,
    )
    for (const one of this.streams.get(id) ?? []) one.enqueue(frame)
    if (ENDED.includes(run.status)) this.cut(id)
  }

  finish(id: string, answer: string): void {
    this.write(id, 'message.snapshot', {
      parts: [{ type: 'text', text: answer }],
    })
    this.write(id, 'run.completed', {
      snapshot_seq: this.run(id).events.length,
    })
  }

  cut(id: string): void {
    for (const one of this.streams.get(id) ?? []) one.close()
    this.streams.delete(id)
  }

  readonly fetch = async (
    input: string,
    init: RequestInit = {},
  ): Promise<Response> => {
    const url = new URL(input)
    const method = init.method ?? 'GET'
    const body: unknown =
      typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    this.requests.push({ method, path: url.pathname, body })
    if (!url.pathname.startsWith('/api/v2/runs')) return this.agent(url)
    if (this.signedOut) return refused(401, 'AUTHENTICATION_REQUIRED')
    const path = url.pathname.slice('/api/v2/runs'.length)
    const headers = new Headers(init.headers)
    if (method === 'POST')
      return this.command(path, headers.get('idempotency-key') ?? '', body)
    if (path === '/receipt')
      return this.receipt(headers.get('run-request-ref') ?? '')
    return this.read(path, url.searchParams, init.signal)
  }

  private agent(url: URL): Response {
    const inputs = { who: { name: 'Who is it for' }, days: { name: 'Days' } }
    const dsl = {
      components: { 'UserFillUp:1': { obj: { params: { inputs } } } },
      graph: {
        nodes: [{ id: 'Retrieval:1', data: { name: 'Look things up' } }],
        edges: [],
      },
    }
    const id = url.pathname.includes('/versions/') ? 'v1' : 'a1'
    return json(200, { retcode: 0, data: { id, title: 'Helper', dsl } })
  }

  private read(
    path: string,
    query: URLSearchParams,
    signal?: AbortSignal | null,
  ): Response {
    if (path.startsWith('/targets/'))
      return json(200, { agent_id: 'a1', ...this.target })
    if (path === '') {
      const runs = [...this.runs.values()].reverse().map((run): RunEntry => ({
        id: run.id,
        status: run.status,
        excerpt: run.text.slice(0, 60),
        revision: 'v1',
        created_at: NOW,
        updated_at: NOW,
      }))
      return json(200, { runs, more: false })
    }
    const [, id, part] = path.split('/')
    const run = this.runs.get(id)
    if (!run) return refused(404, 'RUN_NOT_FOUND')
    const after = Number(query.get('after') ?? 0)
    if (part === 'actions') return json(200, { actions: run.actions })
    if (part === 'events')
      return json(200, {
        events: run.events.slice(after),
        cursor: run.events.length,
        last_event_seq: run.events.length,
        terminal: ENDED.includes(run.status),
      })
    if (part === 'stream') return this.stream(id, after, signal)
    return json(200, {
      run: {
        id,
        status: run.status,
        target: {
          type: 'multirag.canvas',
          mode: 'published',
          id: run.agent,
          revision: 'v1',
        },
        last_event_seq: run.events.length,
        interaction: run.waiting,
        version: 1,
      },
    })
  }

  private stream(
    id: string,
    after: number,
    signal?: AbortSignal | null,
  ): Response {
    const open = this.streams.get(id) ?? new Set()
    this.streams.set(id, open)
    let own: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        own = controller
        open.add(controller)
        for (const event of this.run(id).events.slice(after))
          controller.enqueue(
            new TextEncoder().encode(
              `id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`,
            ),
          )
      },
      cancel: () => void open.delete(own),
    })
    signal?.addEventListener('abort', () => open.delete(own))
    return new Response(body, {
      headers: { 'content-type': 'text/event-stream' },
    })
  }

  private command(path: string, key: string, body: unknown): Response {
    const fields = body as Record<string, unknown> | undefined
    if (path === '/reservation-tickets') {
      this.made += 1
      return json(200, { reservation: `ticket${this.made}` })
    }
    if (path === '/request-keys') {
      const name = key.replace('ticket', 'key')
      this.keys.set(name, {
        operation: String(fields?.operation),
        run_id: fields?.run_id as string | undefined,
      })
      return json(200, {
        request_key: name,
        request_ref: name,
        operation: fields?.operation,
        status: 'reserved',
        next_action: 'recover_original',
      })
    }
    const held = this.keys.get(key)
    if (!held) return refused(404, 'RUN_NOT_FOUND')
    const reply = held.done ?? this.apply(path, held, fields)
    if (reply.ok) held.done = reply
    if (reply.ok && this.lose > 0) {
      this.lose -= 1
      throw new TypeError('Failed to fetch')
    }
    return reply.clone()
  }

  private apply(
    path: string,
    held: { run_id?: string },
    fields: Record<string, unknown> | undefined,
  ): Response {
    if (path === '') {
      const input = fields?.input as { parts: { text: string }[] }
      held.run_id = this.create(input.parts[0].text)
    } else if (path.endsWith(':cancel')) {
      const run = this.run(path.slice(1, -':cancel'.length))
      if (ENDED.includes(run.status)) return refused(409, 'RUN_STATE_CONFLICT')
      this.write(run.id, 'run.cancel_requested', {
        reason_code: 'user_requested',
      })
    } else {
      const run = this.run(path.split('/')[1])
      if (run.waiting?.interaction_id !== fields?.interaction_id)
        return refused(409, 'INTERACTION_STATE_CONFLICT')
      this.write(run.id, 'interaction.submitted', { form_count: 1 })
    }
    const run = this.run(held.run_id ?? '')
    return json(202, { run: { id: run.id, status: run.status, version: 2 } })
  }

  private receipt(ref: string): Response {
    const held = this.keys.get(ref)
    if (!held) return refused(404, 'RUN_NOT_FOUND')
    return json(200, {
      request_ref: ref,
      operation: held.operation,
      status: held.done ? 'accepted' : 'reserved',
      next_action: held.done ? 'observe' : 'recover_original',
      run_id: held.done ? held.run_id : null,
    })
  }
}

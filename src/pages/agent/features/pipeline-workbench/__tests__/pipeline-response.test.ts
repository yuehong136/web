import assert from 'node:assert/strict'
import test from 'node:test'
import { resolvePipelineRunMessageId } from '../pipeline-response'

const receipt = {
  retcode: 0,
  retmsg: 'success',
  data: { message_id: 'task-1' },
}

test('publish the task only once the complete JSON body arrives', async () => {
  let writer!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      writer = controller
    },
  })
  const encoder = new TextEncoder()
  const response = new Response(body, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
  let settled = false
  const result = resolvePipelineRunMessageId(response).then((id) => {
    settled = true
    return id
  })
  writer.enqueue(encoder.encode(JSON.stringify(receipt)))
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
  assert.equal(settled, false)
  writer.close()
  assert.equal(await result, 'task-1')
})

test('reject missing, misplaced, mixed and malformed acknowledgement fields', async () => {
  for (const value of [
    null,
    [],
    {},
    { message_id: 'top-level' },
    { code: 0, data: receipt.data },
    { data: receipt.data },
    { retcode: 0, data: receipt.data },
    { ...receipt, code: 0 },
    { ...receipt, message_id: 'other' },
    { ...receipt, retcode: '0' },
    { ...receipt, retmsg: false },
    { ...receipt, data: false },
    { ...receipt, data: { ...receipt.data, error: 'failed' } },
    ...[false, 3, null, '', ' ', ' other ', {}].map((message_id) => ({
      ...receipt,
      data: { message_id },
    })),
  ])
    await assert.rejects(resolvePipelineRunMessageId(Response.json(value)), {
      code: 'INVALID_RECEIPT',
    })
})

test('HTTP and application errors win over a task ID', async () => {
  await assert.rejects(
    resolvePipelineRunMessageId(
      Response.json({ ...receipt, retmsg: 'Unauthorized' }, { status: 403 }),
    ),
    /Unauthorized/,
  )
  await assert.rejects(
    resolvePipelineRunMessageId(
      Response.json({ ...receipt, retcode: 102, retmsg: 'Queue unavailable' }),
    ),
    /Queue unavailable/,
  )
})

test('reject truncated bodies and disconnects and cancel unused streams', async () => {
  const headers = { 'Content-Type': 'application/json' }
  await assert.rejects(
    resolvePipelineRunMessageId(new Response('{"retcode":0', { headers })),
    SyntaxError,
  )
  await assert.rejects(
    resolvePipelineRunMessageId(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(new Error('connection lost'))
          },
        }),
        { headers },
      ),
    ),
    /connection lost/,
  )
  for (const aborted of [true, false]) {
    let cancelled = false
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: ' + JSON.stringify(receipt) + '\n\ndata: [DONE]\n\n',
            ),
          )
        },
        cancel() {
          cancelled = true
        },
      }),
      {
        headers: {
          'Content-Type': aborted ? 'application/json' : 'text/event-stream',
        },
      },
    )
    await assert.rejects(
      resolvePipelineRunMessageId(
        response,
        aborted ? AbortSignal.abort() : undefined,
      ),
      aborted ? { name: 'AbortError' } : { code: 'INVALID_RECEIPT' },
    )
    assert.equal(cancelled, true)
  }
})

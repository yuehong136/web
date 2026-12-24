// Interactions on a large Agent canvas: dragging a node, moving the pointer
// over edges and typing in a node's form. perf-harness.mjs repeats the
// scenario and takes medians.
import { cdpMetrics, longTaskSummary, openProfiledPage } from './perf-page.mjs'

const AGENT_ID = 'canvas-agent'
const COLUMNS = 10
const ROWS = 5
const DRAG_MOVES = 60
const TYPED = 'measure typing on canvas'

const node = (id, type, label, column, row, form = {}) => ({
  id,
  type,
  position: { x: 320 * column, y: 260 * row },
  data: { label, name: id, form },
  sourcePosition: 'right',
  targetPosition: 'left',
})

/**
 * Rows of connected agents, retrievals and messages, with tools. Begin sits
 * above the middle: the fitted view cuts off the outer columns, and a click on
 * a node outside it would wait for a scroll that never comes.
 */
export function largeGraph(columns = COLUMNS, rows = ROWS) {
  const nodes = [
    node('begin', 'beginNode', 'Begin', 4, -0.6, {
      mode: 'conversational',
      prologue: 'Controlled start',
      inputs: {},
    }),
  ]
  const edges = []
  const connect = (source, target, sourceHandle, targetHandle) =>
    edges.push({
      id: `${source}-${sourceHandle}-${target}`,
      type: 'buttonEdge',
      source,
      target,
      sourceHandle,
      targetHandle,
    })
  for (let row = 0; row < rows; row++) {
    let previous = 'begin'
    for (let column = 0; column < columns; column++) {
      const suffix = `${row}-${column}`
      let id
      if (column === columns - 1) {
        id = `Message:${suffix}`
        nodes.push(
          node(id, 'messageNode', 'Message', column, row, {
            content: ['Done: {begin@sys.query}'],
          }),
        )
      } else if (column % 3 === 1) {
        id = `Retrieval:${suffix}`
        nodes.push(
          node(id, 'retrievalNode', 'Retrieval', column, row, {
            retrieval_from: 'dataset',
            dataset_ids: ['fixture-kb'],
          }),
        )
      } else {
        id = `Agent:${suffix}`
        nodes.push(
          node(id, 'agentNode', 'Agent', column, row, {
            llm_id: 'a'.repeat(32),
            tools: [
              { component_name: 'Retrieval', name: 'Library', params: {} },
              { component_name: 'TavilySearch', name: 'Search', params: {} },
            ],
            mcp: [],
          }),
        )
        const tool = `Tool:${suffix}`
        nodes.push(node(tool, 'toolNode', 'Tool', column, row + 0.5))
        connect(id, tool, 'tool', 'end')
      }
      connect(previous, id, 'start', 'end')
      previous = id
    }
  }
  return { nodes, edges }
}

export async function installLargeAgent(context, graph) {
  const agent = {
    id: AGENT_ID,
    title: 'Large canvas',
    description: '',
    tenant_id: 'fixture',
    canvas_type: 'agent',
    release: false,
    dsl: {
      components: {},
      graph,
      history: [],
      path: [],
      messages: [],
      reference: [],
      globals: {},
      variables: {},
      retrieval: [],
    },
  }
  await context.route(
    new RegExp(`/(?:api/)?v1/agents/${AGENT_ID}(?:/|\\?|$)`),
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 0,
          message: '',
          data: new URL(route.request().url()).pathname.endsWith(AGENT_ID)
            ? agent
            : [],
        }),
      }),
  )
}

/** Runs `action`, then reports main-thread time per step and frame pacing. */
async function measure(page, cdp, steps, action) {
  await page.evaluate(() => {
    window.__perf.longTasks.length = 0
    window.__perf.startFrames()
  })
  const before = await cdpMetrics(cdp)
  await action()
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  )
  const after = await cdpMetrics(cdp)
  const { maxTaskMs, tbtMs } = await page.evaluate(longTaskSummary)
  const frameP95Ms = await page.evaluate(() => {
    const frames = window.__perf
      .stopFrames()
      .slice()
      .sort((a, b) => a - b)
    return frames[Math.floor(frames.length * 0.95)] ?? 0
  })
  return {
    scriptMsPerStep: (after.scriptMs - before.scriptMs) / steps,
    taskMsPerStep: (after.taskMs - before.taskMs) / steps,
    frameP95Ms,
    maxTaskMs,
    tbtMs,
  }
}

/**
 * Screen points on edges that nothing covers, so the pointer meets them. Not
 * the midpoint: the edge's delete button sits there.
 */
function edgePoints(limit) {
  const points = []
  for (const path of document.querySelectorAll('.react-flow__edge-path')) {
    const point = path.getPointAtLength(path.getTotalLength() * 0.3)
    const { x, y } = point.matrixTransform(path.getScreenCTM())
    const hit = document.elementFromPoint(x, y)
    if (hit?.closest('.react-flow__edge')) points.push({ x, y })
    if (points.length === limit) break
  }
  return points
}

/** `cpu` is a slowdown factor; 1 leaves the CPU alone. */
export async function canvasInteraction(browser, { baseURL, cpu }) {
  const { context, page, cdp, pageErrors } = await openProfiledPage(browser, {
    profile: cpu > 1 ? { cpu } : null,
  })
  try {
    const graph = largeGraph()
    await installLargeAgent(context, graph)
    await page.goto(`${baseURL}/agent/${AGENT_ID}`, { waitUntil: 'commit' })
    await page.locator('.react-flow__node[data-id="begin"]').waitFor()
    await page.waitForLoadState('networkidle').catch(() => {})
    await page.waitForTimeout(1500)
    const count = await page.locator('.react-flow__node').count()
    if (count !== graph.nodes.length)
      throw new Error(`canvas drew ${count} of ${graph.nodes.length} nodes`)

    const target = page.locator('.react-flow__node[data-id="Agent:2-3"]')
    const start = await target.boundingBox()
    const x = start.x + start.width / 2
    const y = start.y + start.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 4, y + 4)
    const drag = await measure(page, cdp, DRAG_MOVES, async () => {
      for (let step = 1; step <= DRAG_MOVES; step++) {
        await page.mouse.move(x + 4 + step, y + 4 + (step % 20))
        await page.waitForTimeout(8)
      }
    })
    await page.mouse.up()
    const end = await target.boundingBox()
    if (Math.abs(end.x - start.x) < DRAG_MOVES / 2)
      throw new Error('the node did not follow the pointer')
    await page.keyboard.press('Escape')

    const points = await page.evaluate(edgePoints, 20)
    if (points.length < 5) throw new Error('too few edges to hover')
    const hover = await measure(page, cdp, points.length, async () => {
      for (const point of points) {
        await page.mouse.move(point.x, point.y)
        await page.waitForTimeout(20)
      }
    })

    await page.locator('.react-flow__node[data-id="begin"]').click()
    const field = page.locator('textarea').first()
    await field.waitFor()
    await page.waitForTimeout(500)
    await field.click()
    const typing = await measure(page, cdp, TYPED.length, () =>
      page.keyboard.type(TYPED, { delay: 30 }),
    )
    if (!(await field.inputValue()).includes(TYPED))
      throw new Error('the form did not take the typed text')

    const metrics = {}
    for (const [name, values] of Object.entries({ drag, hover, typing }))
      for (const [key, value] of Object.entries(values))
        metrics[`canvas.cpu${cpu}.${name}.${key}`] = value
    return { metrics, pageErrors }
  } finally {
    await context.close()
  }
}

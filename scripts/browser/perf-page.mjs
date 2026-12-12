// Page setup shared by the runtime performance scenarios (perf-harness.mjs).
import { installProfileOverrides } from './profile-route-loads.mjs'
import { installWorkspaceFixtures } from './workspace-fixtures.mjs'

const MBPS = (1024 * 1024) / 8

export const PROFILES = {
  fast: null,
  // A mid-range laptop on an office line: 4x CPU slowdown, 9 Mbps down,
  // 1.5 Mbps up, 60 ms round trip.
  mid: { cpu: 4, net: { down: 9 * MBPS, up: 1.5 * MBPS, rtt: 60 } },
}

/** Runs in the page before any application code. */
function observerScript() {
  performance.setResourceTimingBufferSize(10000)
  const perf = {
    fcp: null,
    lcp: 0,
    layoutShift: 0,
    longTasks: [],
    events: [],
    frames: [],
  }
  window.__perf = perf
  const observe = (type, handle, options = {}) => {
    try {
      new PerformanceObserver((list) =>
        list.getEntries().forEach(handle),
      ).observe({ type, buffered: true, ...options })
    } catch {
      // The entry type is not supported by this browser.
    }
  }
  observe('paint', (entry) => {
    if (entry.name === 'first-contentful-paint') perf.fcp = entry.startTime
  })
  observe('largest-contentful-paint', (entry) => {
    perf.lcp = entry.startTime
  })
  // What moved after it was drawn, e.g. text redrawn when its font arrives.
  observe('layout-shift', (entry) => {
    if (!entry.hadRecentInput) perf.layoutShift += entry.value
  })
  observe('longtask', (entry) => {
    perf.longTasks.push({ start: entry.startTime, duration: entry.duration })
  })
  observe(
    'event',
    (entry) => {
      perf.events.push({
        name: entry.name,
        interactionId: entry.interactionId,
        duration: entry.duration,
      })
    },
    { durationThreshold: 16 },
  )
  let frameLoop = false
  perf.startFrames = () => {
    perf.frames = []
    frameLoop = true
    let last = performance.now()
    const tick = (now) => {
      if (!frameLoop) return
      perf.frames.push(now - last)
      last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  perf.stopFrames = () => {
    frameLoop = false
    return perf.frames
  }
}

/**
 * Answers completion requests inside the page with a real ReadableStream, so
 * frames arrive on a timer. A routed response would arrive all at once.
 */
function sseScript() {
  const original = window.fetch.bind(window)
  const config = {
    intervalMs: 0,
    charsPerFrame: 20,
    text: '',
    sentinel: '',
    log: [],
  }
  window.__sse = config
  const completion =
    /\/(?:api\/)?v1\/.*(?:completion(?:s)?|chat_service_sse|enhanced_chat_sse)(?:\?|$)/
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url
    if (!completion.test(url)) return original(input, init)
    const full = config.sentinel + '\n\n' + config.text
    const parts = []
    for (let index = 0; index < full.length; index += config.charsPerFrame)
      parts.push(full.slice(index, index + config.charsPerFrame))
    const encoder = new TextEncoder()
    const frame = (value) =>
      encoder.encode('data: ' + JSON.stringify(value) + '\n\n')
    const run = {
      frames: parts.length,
      intervalMs: config.intervalMs,
      start: performance.now(),
      end: 0,
    }
    config.log.push(run)
    const stream = new ReadableStream({
      start(controller) {
        const answer = (part) =>
          controller.enqueue(frame({ retcode: 0, data: { answer: part } }))
        const finish = () => {
          controller.enqueue(
            frame({
              retcode: 0,
              data: { answer: full, reference: { chunks: [] }, final: true },
            }),
          )
          controller.enqueue(frame({ retcode: 0, data: true }))
          controller.close()
          run.end = performance.now()
        }
        if (config.intervalMs <= 0) {
          parts.forEach(answer)
          finish()
          return
        }
        let index = 0
        const timer = setInterval(() => {
          if (index < parts.length) answer(parts[index++])
          else {
            clearInterval(timer)
            finish()
          }
        }, config.intervalMs)
      },
    })
    return Promise.resolve(
      new Response(stream, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      }),
    )
  }
}

/**
 * A fresh context with controlled API fixtures, the in-page observers and
 * optional CPU and network throttling. `auth: false` leaves the visitor signed
 * out with the password-only sign-in flow.
 */
export async function openProfiledPage(
  browser,
  { auth = true, profile = null } = {},
) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  if (auth) {
    await installWorkspaceFixtures(context)
    await installProfileOverrides(context)
  } else
    await context.route(/\/(?:api\/)?v1\//, (route) => {
      const data = new URL(route.request().url()).pathname.endsWith(
        '/auth/login-options',
      )
        ? {
            password: { enabled: true, registration: false },
            feishu: {
              enabled: false,
              domain: 'feishu',
              registration: 'approval',
            },
          }
        : []
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 0, message: '', data }),
      })
    })
  await context.addInitScript(observerScript)
  await context.addInitScript(sseScript)
  const page = await context.newPage()
  // Under 4x CPU a single key press can wait minutes for the main thread.
  page.setDefaultTimeout(profile?.cpu > 1 ? 600000 : 120000)
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  if (profile) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
    if (profile.net) {
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: profile.net.rtt,
        downloadThroughput: profile.net.down,
        uploadThroughput: profile.net.up,
      })
    }
  }
  return { context, page, cdp, pageErrors }
}

export async function cdpMetrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics')
  const value = Object.fromEntries(
    metrics.map((metric) => [metric.name, metric.value]),
  )
  return {
    scriptMs: value.ScriptDuration * 1000,
    layoutMs: value.LayoutDuration * 1000,
    styleMs: value.RecalcStyleDuration * 1000,
    taskMs: value.TaskDuration * 1000,
    heapMB: value.JSHeapUsedSize / 1048576,
  }
}

/** Blocking time and the longest task among the recorded long tasks. */
export function longTaskSummary() {
  const tasks = window.__perf.longTasks
  return {
    tbtMs: tasks.reduce(
      (sum, task) => sum + Math.max(0, task.duration - 50),
      0,
    ),
    maxTaskMs: tasks.reduce((max, task) => Math.max(max, task.duration), 0),
  }
}

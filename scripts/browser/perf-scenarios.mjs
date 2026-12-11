// The three runtime performance scenarios: cold route loads, a streamed answer
// with and without conversation history, and in-app route switches. Each
// returns a flat `metrics` map; perf-harness.mjs repeats them and takes medians.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  PROFILES,
  cdpMetrics,
  longTaskSummary,
  openProfiledPage,
} from './perf-page.mjs'

const composer = (page) => page.locator('textarea').first()

export const COLD_ROUTES = {
  Login: {
    path: '/auth/login',
    auth: false,
    ready: (page) => page.locator('input[type="password"]').first().waitFor(),
  },
  Home: { path: '/home', ready: (page) => composer(page).waitFor() },
  Search: {
    path: '/search/fixture-search',
    ready: (page) => composer(page).waitFor(),
  },
  Agent: {
    path: '/agent/profile-agent',
    ready: (page) =>
      page.locator('.react-flow__node[data-id="begin"]').waitFor(),
  },
}

// First visits, then two pages that are already loaded.
export const NAV_TARGETS = [
  ['knowledge', '/knowledge'],
  ['documents', '/knowledge/fixture-kb/documents'],
  ['modelProviders', '/settings/model-providers'],
  ['agents', '/agents'],
  ['search', '/search/fixture-search'],
  ['homeRevisit', '/home'],
  ['knowledgeRevisit', '/knowledge'],
]

const section = (number, headed = true) =>
  [
    headed
      ? `## Section ${number}: retrieval quality and grounding`
      : `**Part ${number}.** Retrieval quality and grounding, continued without a heading.`,
    'Retrieval-augmented generation keeps the answer tied to **source passages**. The pipeline first rewrites the question, then runs hybrid search (keyword plus vector), reranks the candidates and finally builds a prompt with the top passages. Each claim should point at the passage it came from, so that a reader can *verify* the statement without leaving the page.',
    '- Rewrite the query with conversation context and expand abbreviations.\n- Run BM25 and dense retrieval in parallel, then fuse the scores.\n- Rerank the top 50 candidates with a cross-encoder.\n- Keep citations beside every paragraph; never merge two sources into one marker.',
    '| Stage | Latency (ms) | Recall@10 | Notes |\n| --- | --- | --- | --- |\n| Rewrite | 120 | n/a | small model |\n| Hybrid search | 85 | 0.82 | BM25 + vector |\n| Rerank | 210 | 0.91 | cross-encoder |\n| Generate | 1800 | n/a | streaming |',
    '```typescript\ninterface Passage {\n  id: string\n  score: number\n  text: string\n}\n\nexport function fuse(a: Passage[], b: Passage[], k = 60): Passage[] {\n  const rank = new Map<string, number>()\n  for (const list of [a, b])\n    list.forEach((p, i) => rank.set(p.id, (rank.get(p.id) ?? 0) + 1 / (k + i + 1)))\n  return [...new Map([...a, ...b].map((p) => [p.id, p])).values()].sort(\n    (x, y) => (rank.get(y.id) ?? 0) - (rank.get(x.id) ?? 0),\n  )\n}\n```',
    'In practice the largest gains come from **chunking** and from *metadata filters*: a passage that carries its heading path and document date is far easier to rank than a bare paragraph. Evaluate with a fixed question set and track faithfulness separately from answer relevance.',
  ].join('\n\n')
/** A headed answer with prose, a list, a table and a code block, four times. */
export const ANSWER = [1, 2, 3, 4].map((number) => section(number)).join('\n\n')
/**
 * The same answer without headings. A renderer that only splits a streamed
 * document at headings parses all of it again on every frame.
 */
export const PLAIN_ANSWER = [1, 2, 3, 4]
  .map((number) => section(number, false))
  .join('\n\n')
export const ANSWERS = { headed: ANSWER, plain: PLAIN_ANSWER }
const STREAM_CHARS_PER_FRAME = 20
const STREAM_INTERVAL_MS = 25

const prefixed = (prefix, values) =>
  Object.fromEntries(
    Object.entries(values)
      .filter(([, value]) => typeof value === 'number' && isFinite(value))
      .map(([key, value]) => [`${prefix}.${key}`, value]),
  )

/** `profile` is a key of PROFILES. */
export async function coldLoad(browser, { baseURL, name, profile }) {
  const route = COLD_ROUTES[name]
  const { context, page, pageErrors } = await openProfiledPage(browser, {
    auth: route.auth !== false,
    profile: PROFILES[profile],
  })
  try {
    await page.goto(baseURL + route.path, { waitUntil: 'commit' })
    await route.ready(page)
    const readyMs = await page.evaluate(() => performance.now())
    await page.waitForLoadState('networkidle').catch(() => {})
    await page.waitForTimeout(1500)
    const timing = await page.evaluate(() => ({
      fcpMs: window.__perf.fcp,
      lcpMs: window.__perf.lcp || null,
      layoutShift: window.__perf.layoutShift,
    }))
    // The app marks the moment it starts idle work (`whenIdle` and
    // `whenSettled` in src/lib/idle.ts): warming up the conversation view and
    // the navigation's routes, once the page has finished loading. Scripts
    // requested and long tasks started from then on are not part of the first
    // load and are reported on their own.
    const blocking = await page.evaluate(() => {
      const idleFrom =
        performance.getEntriesByName('idle-work', 'mark')[0]?.startTime ??
        Infinity
      const blockingMs = (tasks) =>
        tasks.reduce((sum, task) => sum + Math.max(0, task.duration - 50), 0)
      const tasks = window.__perf.longTasks
      const loading = tasks.filter((task) => task.start < idleFrom)
      return {
        tbtMs: blockingMs(loading),
        tbtIdleMs: blockingMs(tasks) - blockingMs(loading),
        maxTaskMs: loading.reduce(
          (max, task) => Math.max(max, task.duration),
          0,
        ),
      }
    })
    const size = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource')
      const idleFrom =
        performance.getEntriesByName('idle-work', 'mark')[0]?.startTime ??
        Infinity
      const group = (pattern, wanted = () => true) => {
        const rows = resources.filter(
          (entry) =>
            pattern.test(new URL(entry.name).pathname) && wanted(entry),
        )
        const kb = (field) =>
          rows.reduce((sum, entry) => sum + entry[field], 0) / 1024
        return {
          requests: rows.length,
          kb: kb('encodedBodySize'),
          decodedKB: kb('decodedBodySize'),
        }
      }
      const first = (entry) => entry.startTime < idleFrom
      const later = (entry) => entry.startTime >= idleFrom
      const js = group(/\.m?js$/, first)
      const idleJs = group(/\.m?js$/, later)
      const css = group(/\.css$/, first)
      const idleCss = group(/\.css$/, later)
      const fonts = group(/\.(woff2?|ttf|otf)$/)
      return {
        jsKB: js.kb,
        jsRequests: js.requests,
        jsIdleKB: idleJs.kb,
        jsIdleRequests: idleJs.requests,
        cssKB: css.kb,
        cssRequests: css.requests,
        // What the style engine parses, whatever the transfer encoding.
        cssDecodedKB: css.decodedKB,
        cssIdleKB: idleCss.kb,
        fontKB: fonts.kb,
        fontRequests: fonts.requests,
        // The rendered tree. The head is left out: every lazy chunk adds a
        // `modulepreload` link there, which costs no layout or style work.
        domNodes: document.body.getElementsByTagName('*').length,
      }
    })
    return {
      metrics: {
        ...prefixed(`cold.${profile}.${name}`, {
          readyMs,
          ...timing,
          ...blocking,
        }),
        // Bytes, requests and DOM size do not depend on the throttling profile.
        ...prefixed(`cold.${name}`, size),
      },
      pageErrors,
    }
  } finally {
    await context.close()
  }
}

async function selectApp(page) {
  await page
    .getByRole('button', { name: 'Select connectors or apps', exact: true })
    .click()
  await page.getByRole('button', { name: 'Apps', exact: true }).click()
  await page
    .getByRole('button', { name: /^Research assistant(?:\s|$)/ })
    .first()
    .click()
}

const turnState = (page) =>
  page.evaluate(() => ({
    requests: window.__sse.log.length,
    completed: document.querySelectorAll('[data-run-phase="completed"]').length,
  }))

/**
 * Runs in the page. Deferred work such as code highlighting still adds nodes
 * after a run completes, later still on a slow CPU, so the count is taken once
 * it has stopped changing.
 */
async function settledDomNodes() {
  const count = () => document.body.getElementsByTagName('*').length
  let last = count()
  for (
    let stable = 0, waited = 0;
    stable < 4 && waited < 60000;
    waited += 250
  ) {
    await new Promise((resolve) => setTimeout(resolve, 250))
    const next = count()
    stable = next === last ? stable + 1 : 0
    last = next
  }
  return last
}

/** Samples the page's CPU into `file` between the two calls; no file, no sampling. */
async function startCpuProfile(cdp, file) {
  if (!file) return
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
  await cdp.send('Profiler.start')
}

async function saveCpuProfile(cdp, file) {
  if (!file) return
  const { profile } = await cdp.send('Profiler.stop')
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(profile))
}

/**
 * Sends one question and waits for the answer to finish. A measured turn
 * streams 20 characters every 25 ms; an unmeasured one delivers the whole
 * answer in one frame, which builds history without the streaming cost.
 */
async function sendTurn(
  page,
  cdp,
  { index, measure, cpuProfile, text = ANSWER },
) {
  await page.evaluate(
    (config) => {
      Object.assign(window.__sse, config)
      window.__perf.longTasks.length = 0
    },
    {
      sentinel: `TURN_${index}_SENTINEL`,
      text,
      intervalMs: measure ? STREAM_INTERVAL_MS : 0,
      charsPerFrame: measure ? STREAM_CHARS_PER_FRAME : text.length + 64,
    },
  )
  const input = composer(page)
  await input.fill(`Question ${index}: explain retrieval grounding`)
  const state = await turnState(page)
  const before = await cdpMetrics(cdp)
  if (measure) await page.evaluate(() => window.__perf.startFrames())
  await startCpuProfile(cdp, cpuProfile)
  const startedAt = Date.now()
  await input.press('Enter')
  // Polled sparsely: a text search over a long transcript on every frame would
  // itself show up in the numbers.
  await page.waitForFunction(
    ({ requests, completed }) =>
      window.__sse.log.length > requests &&
      window.__sse.log.at(-1).end > 0 &&
      document.querySelectorAll('[data-run-phase="completed"]').length >
        completed,
    state,
    { polling: 100 },
  )
  const wallMs = Date.now() - startedAt
  await saveCpuProfile(cdp, cpuProfile)
  if (!measure) return null
  const after = await cdpMetrics(cdp)
  const blocking = await page.evaluate(longTaskSummary)
  const inPage = await page.evaluate(() => {
    const frames = window.__perf
      .stopFrames()
      .slice()
      .sort((a, b) => a - b)
    const run = window.__sse.log.at(-1)
    return {
      chunks: run.frames,
      frameP95Ms: frames[Math.floor(frames.length * 0.95)] ?? 0,
      framesOver50: frames.filter((frame) => frame > 50).length,
    }
  })
  const domNodes = await page.evaluate(settledDomNodes)
  const scriptMs = after.scriptMs - before.scriptMs
  return {
    wallMs,
    // How far the finished answer lags a stream delivered on schedule. A busy
    // main thread also delays the in-page timer that emits the frames.
    lagMs: Math.max(0, wallMs - inPage.chunks * STREAM_INTERVAL_MS),
    scriptMs,
    scriptMsPerChunk: scriptMs / inPage.chunks,
    layoutMs: after.layoutMs - before.layoutMs,
    styleMs: after.styleMs - before.styleMs,
    heapMB: after.heapMB,
    ...blocking,
    ...inPage,
    domNodes,
  }
}

const TYPED = 'measure typing latency with history'

/**
 * Types into the composer and reports latency per keystroke. Event Timing
 * only records events slower than 16 ms; a keystroke with no entry counts as 0.
 */
async function typingProbe(page, cdp, cpuProfile) {
  await page.evaluate(() => (window.__perf.events.length = 0))
  await composer(page).click()
  await startCpuProfile(cdp, cpuProfile)
  await page.keyboard.type(TYPED, { delay: 40 })
  await page.waitForTimeout(600)
  await saveCpuProfile(cdp, cpuProfile)
  const result = await page.evaluate((keystrokes) => {
    const keyEvent = /^(keydown|keypress|keyup|beforeinput|input)$/
    const slowest = new Map()
    for (const event of window.__perf.events) {
      if (!event.interactionId || !keyEvent.test(event.name)) continue
      slowest.set(
        event.interactionId,
        Math.max(slowest.get(event.interactionId) ?? 0, event.duration),
      )
    }
    const durations = [...slowest.values()]
    while (durations.length < keystrokes) durations.push(0)
    durations.sort((a, b) => a - b)
    return {
      p50Ms: durations[Math.floor(durations.length * 0.5)],
      p95Ms: durations[Math.floor(durations.length * 0.95)],
      maxMs: durations.at(-1),
    }
  }, TYPED.length)
  await composer(page).fill('')
  return result
}

/**
 * The surfaces a conversation is measured on. Home keeps the metric names it
 * had before there was a second surface, so its reports stay comparable.
 */
export const STREAM_SURFACES = {
  home: { path: '/home', prefix: 'stream', prepare: selectApp },
  // Explore opens on the first app of the fixture, so there is nothing to pick.
  explore: { path: '/explore', prefix: 'stream.explore' },
}

/**
 * One conversation: a warm-up turn, a measured turn with a short history,
 * `historyTurns` filler turns, then a measured turn with a long history.
 * `cpuProfileDir` saves a sampled CPU profile of each measured turn for
 * DevTools; sampling slows the page, so such a run is no baseline.
 */
export async function streaming(
  browser,
  {
    baseURL,
    cpu,
    historyTurns,
    cpuProfileDir,
    answer = 'headed',
    surface = 'home',
  },
) {
  const text = ANSWERS[answer]
  const { path: route, prefix, prepare } = STREAM_SURFACES[surface]
  const profileFile = (name) =>
    cpuProfileDir &&
    path.join(
      cpuProfileDir,
      `${prefix.replaceAll('.', '-')}-cpu${cpu}-${name}.cpuprofile`,
    )
  const { context, page, cdp, pageErrors } = await openProfiledPage(browser, {
    profile: cpu > 1 ? { cpu } : null,
  })
  try {
    await page.goto(baseURL + route, { waitUntil: 'commit' })
    await composer(page).waitFor()
    await page.waitForLoadState('networkidle').catch(() => {})
    await prepare?.(page)
    // The first answer loads on-demand code: highlighter grammars, table parts.
    await sendTurn(page, cdp, { index: 1, measure: false, text })
    const short = await sendTurn(page, cdp, {
      index: 2,
      text,
      measure: true,
      cpuProfile: profileFile('short'),
    })
    const typingShort = await typingProbe(
      page,
      cdp,
      profileFile('typing-short'),
    )
    for (let index = 3; index < 3 + historyTurns; index++)
      await sendTurn(page, cdp, { index, measure: false, text })
    const long = await sendTurn(page, cdp, {
      index: 3 + historyTurns,
      text,
      measure: true,
      cpuProfile: profileFile('long'),
    })
    const typingLong = await typingProbe(page, cdp, profileFile('typing-long'))
    const scope = `${prefix}.cpu${cpu}`
    return {
      metrics: {
        ...prefixed(`${scope}.short`, { ...short, domNodes: undefined }),
        ...prefixed(`${scope}.long`, { ...long, domNodes: undefined }),
        ...prefixed(`${scope}.typingShort`, typingShort),
        ...prefixed(`${scope}.typingLong`, typingLong),
        // DOM size does not depend on the CPU profile.
        [`${prefix}.short.domNodes`]: short.domNodes,
        [`${prefix}.long.domNodes`]: long.domNodes,
      },
      pageErrors,
    }
  } finally {
    await context.close()
  }
}

/** Runs in the page: switches route through the router and waits to settle. */
async function switchRoute(target) {
  const shell = document.querySelector('nav') || document.querySelector('aside')
  if (shell) shell.__perfMark = true
  window.__perf.longTasks.length = 0
  const startedAt = performance.now()
  history.pushState({}, '', target)
  dispatchEvent(new PopStateEvent('popstate'))
  // Settled: no new resource entry and no DOM change for 400 ms.
  let lastChange = performance.now()
  let resourceCount = performance.getEntriesByType('resource').length
  const observer = new MutationObserver(() => (lastChange = performance.now()))
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      const count = performance.getEntriesByType('resource').length
      if (count !== resourceCount) {
        resourceCount = count
        lastChange = performance.now()
      }
      const now = performance.now()
      if (now - lastChange > 400 || now - startedAt > 20000) {
        clearInterval(timer)
        resolve()
      }
    }, 50)
  })
  observer.disconnect()
  const resources = performance
    .getEntriesByType('resource')
    .filter((entry) => entry.startTime >= startedAt)
  const assets = resources.filter((entry) =>
    /\.(m?js|css)$/.test(new URL(entry.name).pathname),
  )
  const api = resources.filter((entry) => entry.name.includes('/v1/'))
  const shellNow =
    document.querySelector('nav') || document.querySelector('aside')
  return {
    settleMs: lastChange - startedAt,
    assetRequests: assets.length,
    assetKB:
      assets.reduce((sum, entry) => sum + entry.encodedBodySize, 0) / 1024,
    firstApiStartMs: api.length
      ? Math.min(...api.map((entry) => entry.startTime - startedAt))
      : undefined,
    tbtMs: window.__perf.longTasks.reduce(
      (sum, task) => sum + Math.max(0, task.duration - 50),
      0,
    ),
    shellReplaced: shellNow && shellNow.__perfMark ? 0 : 1,
  }
}

/**
 * Runs in the page: resolves once the app's idle warm-up is over. The app
 * starts it when the page has finished loading and warms the navigation's
 * sections one after another, so "over" is: the `idle-work` mark is there and
 * no resource has finished for 1.5 s. A build that warms nothing up is given
 * 15 s at most.
 */
async function warmUpOver() {
  const startedAt = performance.now()
  let resourceCount = performance.getEntriesByType('resource').length
  let lastChange = startedAt
  await new Promise((resolve) => {
    const timer = setInterval(() => {
      const now = performance.now()
      const count = performance.getEntriesByType('resource').length
      if (count !== resourceCount) {
        resourceCount = count
        lastChange = now
      }
      const warming =
        performance.getEntriesByName('idle-work', 'mark').length > 0
      if ((warming && now - lastChange > 1500) || now - startedAt > 15000) {
        clearInterval(timer)
        resolve()
      }
    }, 100)
  })
}

/** `profile` is a key of PROFILES. */
export async function navigation(browser, { baseURL, profile }) {
  const { context, page, pageErrors } = await openProfiledPage(browser, {
    profile: PROFILES[profile],
  })
  try {
    await page.goto(baseURL + '/home', { waitUntil: 'commit' })
    await COLD_ROUTES.Home.ready(page)
    await page.waitForLoadState('networkidle').catch(() => {})
    // Every run switches between the same warmed sections. Measured at a
    // fixed delay instead, the first switches would load more or less code
    // depending on how far the warm-up had got.
    await page.evaluate(warmUpOver)
    const metrics = {}
    let shellReplaced = 0
    for (const [name, target] of NAV_TARGETS) {
      const row = await page.evaluate(switchRoute, target)
      shellReplaced += row.shellReplaced
      Object.assign(
        metrics,
        prefixed(`nav.${profile}.${name}`, {
          settleMs: row.settleMs,
          firstApiStartMs: row.firstApiStartMs,
          tbtMs: row.tbtMs,
        }),
        // Requests and bytes do not depend on the throttling profile.
        prefixed(`nav.${name}`, {
          assetRequests: row.assetRequests,
          assetKB: row.assetKB,
        }),
      )
      await page.waitForTimeout(800)
    }
    metrics['nav.shellReplaced'] = shellReplaced
    return { metrics, pageErrors }
  } finally {
    await context.close()
  }
}

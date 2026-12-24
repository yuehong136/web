#!/usr/bin/env node

/**
 * Runtime performance harness. Run after `npm run build`.
 *
 * Serves dist with `vite preview`, answers the API from the shared fixtures
 * and measures cold route loads, a streamed answer with a short and a long
 * history, in-app route switches and interactions on a large Agent canvas.
 * Every scenario runs several times; the report holds the median, minimum and
 * maximum of each metric.
 *
 *   --runs N          repeats of every scenario (default 5)
 *   --stream-runs N   streaming repeats, when they should differ from --runs
 *   --scenarios LIST  cold,nav,stream,canvas (default all)
 *   --profiles LIST   fast,mid for cold and navigation (default both)
 *   --stream-cpu LIST CPU slowdown factors for streaming and the canvas
 *                     (default 1)
 *   --stream-surfaces LIST  conversations to stream in: home,explore (default
 *                     both); Explore's metrics are named stream.explore.*
 *   --history N       filler turns before the long-history turn (default 20)
 *   --answer KIND     streamed answer: headed (default) or plain, the same
 *                     text without headings; budgets come from headed runs
 *   --out FILE        report path
 *   --dist DIR        build to serve (default dist), e.g. an unminified one
 *   --cpu-profile DIR save a CPU profile of each measured streaming turn;
 *                     sampling slows the page, so do not budget from such a run
 *
 * BROWSER_CHANNEL picks an installed browser (for example `chrome`);
 * PERF_BASE_URL measures an already running server instead of dist.
 */

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { aggregateRuns } from '../perf-budget.mjs'
import {
  ANSWERS,
  COLD_ROUTES,
  STREAM_SURFACES,
  coldLoad,
  navigation,
  streaming,
} from './perf-scenarios.mjs'
import { canvasInteraction } from './perf-canvas.mjs'

const { values: args } = parseArgs({
  options: {
    runs: { type: 'string', default: '5' },
    'stream-runs': { type: 'string' },
    scenarios: { type: 'string', default: 'cold,nav,stream,canvas' },
    profiles: { type: 'string', default: 'fast,mid' },
    'stream-cpu': { type: 'string', default: '1' },
    'stream-surfaces': { type: 'string', default: 'home,explore' },
    history: { type: 'string', default: '20' },
    answer: { type: 'string', default: 'headed' },
    'cpu-profile': { type: 'string' },
    dist: { type: 'string', default: 'dist' },
    out: {
      type: 'string',
      default: 'output/playwright/round2/perf/perf-report.json',
    },
  },
})
const list = (value) => value.split(',').filter(Boolean)
const options = {
  runs: Number(args.runs),
  streamRuns: Number(args['stream-runs'] ?? args.runs),
  scenarios: list(args.scenarios),
  profiles: list(args.profiles),
  streamCpu: list(args['stream-cpu']).map(Number),
  streamSurfaces: list(args['stream-surfaces']),
  historyTurns: Number(args.history),
  cpuProfileDir: args['cpu-profile'],
  dist: args.dist,
  answer: args.answer,
}
if (!(options.answer in ANSWERS))
  throw new Error(`--answer must be one of: ${Object.keys(ANSWERS).join(', ')}`)
for (const surface of options.streamSurfaces)
  if (!(surface in STREAM_SURFACES))
    throw new Error(
      `--stream-surfaces takes: ${Object.keys(STREAM_SURFACES).join(', ')}`,
    )

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

function gitState() {
  const git = (...argv) => execFileSync('git', argv, { encoding: 'utf8' })
  try {
    return {
      commit: git('rev-parse', 'HEAD').trim(),
      // Tracked files only: the build under test may include uncommitted work.
      dirty: git('status', '--porcelain', '--untracked-files=no').trim() !== '',
    }
  } catch {
    return { commit: null, dirty: null }
  }
}

const { chromium } = await import('playwright')
let server = null
let baseURL = process.env.PERF_BASE_URL
if (!baseURL) {
  const { preview } = await import('vite')
  const port = await freePort()
  server = await preview({
    configFile: false,
    build: { outDir: options.dist },
    preview: { host: '127.0.0.1', port, strictPort: true },
  })
  baseURL = `http://127.0.0.1:${port}`
}
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === 'darwin' ? 'chrome' : undefined),
  headless: true,
})

const runs = []
const failures = []
const browserVersion = browser.version()
const git = gitState()
const manifest = await readFile(
  path.join(options.dist, '.vite/manifest.json'),
).catch(() => null)

/** Written after every repeat, so an interrupted run keeps what it measured. */
async function writeReport() {
  const report = {
    measuredAt: new Date().toISOString(),
    ...git,
    manifestSha256: manifest
      ? createHash('sha256').update(manifest).digest('hex')
      : null,
    machine: {
      cpu: os.cpus()[0]?.model.trim() ?? null,
      cores: os.cpus().length,
      memoryGB: Math.round(os.totalmem() / 1024 ** 3),
      platform: process.platform,
      release: os.release(),
      node: process.version,
    },
    browser: browserVersion,
    options: {
      ...options,
      answerChars: ANSWERS[options.answer].length,
      measuredRemote: !server,
    },
    metrics: aggregateRuns(runs),
    failures,
    limitations: [
      'API and streamed answers are fixtures: no backend, provider or real network latency is measured.',
      'Fresh contexts reset module, storage and HTTP cache state; OS and disk caches stay warm.',
      'vite preview compresses with gzip; production compression and caching may differ.',
      'Time metrics depend on the machine. Compare them only between runs on the same machine.',
      'Keystroke latency comes from Event Timing, which records nothing below 16 ms; such keystrokes count as 0.',
    ],
  }
  await mkdir(path.dirname(args.out), { recursive: true })
  await writeFile(args.out, JSON.stringify(report, null, 2) + '\n')
  return report
}

/** Runs one scenario repeat; a failure is recorded and the run goes on. */
async function measure(scenario, action) {
  try {
    const { metrics, pageErrors } = await action()
    runs.push(metrics)
    for (const message of pageErrors)
      failures.push({ scenario, message: `page error: ${message}` })
    return metrics
  } catch (error) {
    failures.push({ scenario, message: String(error).split('\n')[0] })
    console.log(`${scenario} FAILED: ${String(error).split('\n')[0]}`)
    return null
  } finally {
    await writeReport()
  }
}
const show = (metrics, names) =>
  names
    .filter((name) => metrics?.[name] !== undefined)
    .map((name) => `${name.split('.').at(-1)}=${Math.round(metrics[name])}`)
    .join(' ')

try {
  if (options.scenarios.includes('cold'))
    for (const profile of options.profiles)
      for (const name of Object.keys(COLD_ROUTES))
        for (let run = 1; run <= options.runs; run++) {
          const scope = `cold.${profile}.${name}`
          const metrics = await measure(scope, () =>
            coldLoad(browser, { baseURL, name, profile }),
          )
          console.log(
            `${scope} #${run}: ${show(metrics, [`${scope}.fcpMs`, `${scope}.lcpMs`, `${scope}.tbtMs`, `cold.${name}.jsKB`, `cold.${name}.domNodes`])}`,
          )
        }
  if (options.scenarios.includes('nav'))
    for (const profile of options.profiles)
      for (let run = 1; run <= options.runs; run++) {
        const scope = `nav.${profile}`
        const metrics = await measure(scope, () =>
          navigation(browser, { baseURL, profile }),
        )
        console.log(
          `${scope} #${run}: ${show(metrics, [`${scope}.knowledge.settleMs`, `${scope}.search.settleMs`, 'nav.shellReplaced'])}`,
        )
      }
  if (options.scenarios.includes('stream'))
    for (const surface of options.streamSurfaces)
      for (const cpu of options.streamCpu)
        for (let run = 1; run <= options.streamRuns; run++) {
          const { prefix } = STREAM_SURFACES[surface]
          const scope = `${prefix}.cpu${cpu}`
          const metrics = await measure(scope, () =>
            streaming(browser, {
              baseURL,
              cpu,
              surface,
              historyTurns: options.historyTurns,
              cpuProfileDir: options.cpuProfileDir,
              answer: options.answer,
            }),
          )
          console.log(
            `${scope} #${run}: ${show(metrics, [`${scope}.short.wallMs`, `${scope}.long.wallMs`, `${scope}.typingLong.p95Ms`, `${prefix}.long.domNodes`])}`,
          )
        }
  if (options.scenarios.includes('canvas'))
    for (const cpu of options.streamCpu)
      for (let run = 1; run <= options.runs; run++) {
        const scope = `canvas.cpu${cpu}`
        const metrics = await measure(scope, () =>
          canvasInteraction(browser, { baseURL, cpu }),
        )
        console.log(
          `${scope} #${run}: ${['drag', 'hover', 'typing'].map((name) => `${name} ${metrics?.[`${scope}.${name}.scriptMsPerStep`]?.toFixed(1)}ms/step`).join(' ')}`,
        )
      }
} finally {
  await browser.close()
  if (server) await new Promise((resolve) => server.httpServer.close(resolve))
  const report = await writeReport()
  console.log(
    `Report: ${args.out} (${Object.keys(report.metrics).length} metrics, ${failures.length} failures)`,
  )
  if (failures.length) process.exitCode = 1
}

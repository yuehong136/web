/**
 * Reliable runs in a real browser, in front of real MultiRAG processes.
 *
 * MultiRAG starts them and prints one line of JSON with the addresses:
 *
 *   python -m tests.support.run_stage <empty folder> > stage.json
 *   VITE_API_BASE_URL=http://localhost:4319 npx vite build --outDir <dist>
 *   node scripts/browser/verify-reliable-runs.mjs <stage.json> <dist> [part ...]
 *
 * The browser is an installed one: BROWSER_CHANNEL, chrome by default. These
 * parts run only when they are named: "before" with the build of an older
 * version, "without" and "taking" because they restart the site.
 */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import path from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const [stageFile, dist, ...only] = process.argv.slice(2)
const stage = JSON.parse(readFileSync(stageFile, 'utf8').split('\n')[0])
const origin = 'http://localhost:4319'
const shots = path.resolve(dist, '..', 'shots')
mkdirSync(shots, { recursive: true })

async function control(name, given) {
  const response = await fetch(`${stage.control}/${name}`, {
    method: given ? 'POST' : 'GET',
    body: given && JSON.stringify(given),
  })
  const answer = await response.json()
  if (!response.ok) throw new Error(`${name}: ${answer}`)
  return answer
}
const facts = () => control('facts')
const statusOf = async (id) =>
  (await facts()).runs.find((run) => run.id === id)?.status

process.env.VITE_API_BASE_URL = stage.api
const server = await preview({
  build: { outDir: path.resolve(dist) },
  preview: {
    port: 4320,
    strictPort: true,
    host: '127.0.0.1',
    allowedHosts: true,
  },
  logLevel: 'error',
})
/** The network between the browser and the site. "silent" swallows everything. */
const network = {
  mode: 'open',
  sockets: new Set(),
  switch(mode) {
    this.mode = mode
    if (mode === 'cut') for (const socket of this.sockets) socket.destroy()
  },
}
const relay = createServer((near) => {
  if (network.mode === 'cut') return near.destroy()
  const far = connect(4320, '127.0.0.1')
  for (const [from, to] of [
    [near, far],
    [far, near],
  ]) {
    network.sockets.add(from)
    from.on('data', (data) => network.mode === 'open' && to.write(data))
    from.on('error', () => to.destroy())
    from.on('close', () => {
      network.sockets.delete(from)
      to.destroy()
    })
  }
}).listen(4319, '127.0.0.1')
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
})

/** Another device of the same person. */
async function device(options = {}) {
  const context = await browser.newContext({
    locale: 'zh-CN',
    viewport: { width: 1280, height: 800 },
    ...options,
  })
  await context.addInitScript((token) => {
    if (localStorage.getItem('auth_token')) return
    const user = { id: 'stage', nickname: 'Same', email: 'same@test.invalid' }
    localStorage.setItem('auth_token', token)
    localStorage.setItem('user_info', JSON.stringify(user))
    const state = { user, tenant: null, token, isAuthenticated: true }
    localStorage.setItem('auth-storage', JSON.stringify({ state, version: 0 }))
  }, stage.token)
  context.setDefaultTimeout(15000)
  return context
}
async function open(context, address) {
  const page = await context.newPage()
  page.problems = []
  page.on('pageerror', (error) => page.problems.push(error.message))
  await page.goto(origin + address)
  return page
}
const runs = (agent, id = '') =>
  `/agent/${stage.agents[agent]}/runs${id && `/${id}`}`
const status = (page) => page.locator('main output').first()
const shows = (page, text, timeout = 15000) =>
  page.locator('main').getByText(text).first().waitFor({ timeout })
const button = (page, name) =>
  page.getByRole('button', { name, exact: true }).last()

/** Loses the reply to matching requests after the server has carried them out. */
async function losing(page, pattern, times = 1) {
  let left = times
  await page.route(pattern, async (route) => {
    if (route.request().method() !== 'POST' || left === 0)
      return route.fallback()
    left -= 1
    await route.fetch()
    return route.abort('connectionreset')
  })
  return () => assert.equal(left, 0, 'No reply was lost')
}
async function start(page, text) {
  await page.locator('main textarea').fill(text)
  await button(page, '开始运行').click()
  await page.waitForURL(/\/runs\/[0-9a-f]+$/)
  return page.url().split('/').at(-1)
}
async function answer(page, name = 'Ada') {
  await shows(page, '需要你填写')
  await page.locator('main form input').first().fill(name)
  await button(page, '提交').click()
}
const newRuns = async (work) => {
  const before = (await facts()).runs.length
  await work()
  return (await facts()).runs.length - before
}

const parts = {
  async 'start, form, reload, another device'() {
    const context = await device()
    const page = await open(
      context,
      `/agent/${stage.agents.trip}/explore?isNew=true`,
    )
    const entry = page.getByRole('link', { name: '可靠运行' })
    await entry.waitFor()
    await entry.click()
    await shows(page, '每次都是一个独立的运行')
    let id
    const made = await newRuns(async () => {
      await page.locator('main textarea').fill('Plan the trip')
      await button(page, '开始运行').dblclick()
      await page.waitForURL(/\/runs\/[0-9a-f]+$/)
      id = page.url().split('/').at(-1)
      await shows(page, '需要你填写')
      const took = []
      for (let turn = 0; turn < 7; turn += 1) {
        const begun = Date.now()
        await page.reload()
        await shows(page, '需要你填写')
        took.push(Date.now() - begun)
      }
      console.log('  form is back after a reload, ms:', took.join(' '))
      const [, , , median] = took.sort((one, other) => one - other)
      assert.ok(median < 2000, `The form takes ${median} ms to come back`)
      await page.close()
      const again = await open(context, runs('trip', id))
      await shows(again, '需要你填写')
      await again.close()
      const other = await open(await device(), runs('trip', id))
      await shows(other, '需要你填写')
      await answer(other)
      await shows(other, 'Ada: [1][2][3] 113', 30000)
      assert.equal(await status(other).innerText(), '已完成')
      assert.deepEqual(other.problems, [])
    })
    assert.equal(made, 1)
  },

  async 'lost replies'() {
    const page = await open(await device(), runs('trip'))
    await shows(page, '每次都是一个独立的运行')
    const made = await newRuns(async () => {
      const created = await losing(page, '**/api/v2/runs')
      await start(page, 'Lost acceptance')
      created()
      const sent = await losing(page, '**/interactions')
      await answer(page, 'Bea')
      await shows(page, 'Bea: [1][2][3] 113', 30000)
      sent()
      await page.goto(origin + runs('trip'))
      const id = await start(page, 'Lost cancellation')
      await shows(page, '需要你填写')
      const cancelled = await losing(page, '**/*:cancel')
      await button(page, '取消运行').click()
      await button(page, '取消运行').click()
      await shows(page, '运行已取消。', 40000)
      cancelled()
      assert.equal(await statusOf(id), 'cancelled')
    })
    assert.equal(made, 2)
  },

  async 'two pages answer one form'() {
    const context = await device()
    const one = await open(context, runs('trip'))
    const id = await start(one, 'Two pages')
    const two = await open(context, runs('trip', id))
    for (const page of [one, two]) {
      await shows(page, '需要你填写')
      await page.locator('main form input').first().fill('Cleo')
    }
    // Both requests are on their way before either page can hear of the other.
    let both
    const met = new Promise((done) => (both = done))
    let waiting = 0
    for (const page of [one, two])
      await page.route('**/interactions', async (route) => {
        waiting += 1
        if (waiting === 2) both()
        await met
        await route.continue()
      })
    await Promise.all([
      button(one, '提交').click(),
      button(two, '提交').click(),
    ])
    for (const page of [one, two])
      await shows(page, 'Cleo: [1][2][3] 113', 30000)
    const told = await Promise.all(
      [one, two].map((page) => page.getByText('别处已经提交过').count()),
    )
    assert.equal(told[0] + told[1], 1, `told: ${told}`)
  },

  async 'offline, API restart, killed worker'() {
    const context = await device()
    const page = await open(context, runs('trip'))
    await control('kill', { name: state.worker })
    state.worker = ''
    const stuck = await control('worker', {
      at: 'node:VariableAssigner:bad',
      slots: 8,
    })
    const id = await start(page, 'Hard times')
    await answer(page, 'Dan')
    await shows(page, '运行中')
    await until(
      async () => stuck in (await facts()).reached,
      'the node was reached',
    )
    // A cable that is pulled, and then a network that swallows everything.
    for (const mode of ['cut', 'silent']) {
      const cut = Date.now()
      network.switch(mode)
      await shows(page, '正在重新连接', 90000)
      console.log(`  ${mode} was noticed after`, Date.now() - cut, 'ms')
      assert.equal(await status(page).innerText(), '运行中')
      await page.screenshot({ path: path.join(shots, `${mode}.png`) })
      const back = Date.now()
      network.switch('open')
      await gone(page, '正在重新连接', 30000)
      console.log('  and gone after', Date.now() - back, 'ms')
    }
    await control('api', { do: 'kill' })
    await shows(page, '正在重新连接', 60000)
    assert.equal(await status(page).innerText(), '运行中')
    await control('api', { do: 'start' })
    await gone(page, '正在重新连接', 30000)
    state.worker = await control('worker', {})
    await control('kill', { name: stuck })
    const begun = Date.now()
    await shows(page, 'Dan: [1][2][3] 113', 60000)
    console.log('  taken over after', Date.now() - begun, 'ms')
    assert.equal(await statusOf(id), 'completed')
    assert.equal(await page.getByText('失败').count(), 0)
  },

  async 'cancel while an action is on its way'() {
    // The bank pays, but gives no number and later knows nothing of it.
    const order = `mute-hidden-${Date.now()}`
    const id = await control('run', {
      agent: 'bank',
      text: JSON.stringify({
        plan: [[['pay', { order, amount: 100 }]]],
        say: 'paid',
      }),
    })
    const page = await open(await device(), runs('bank', id))
    await answer(page)
    await until(
      async () => (await facts()).effects.some((one) => one.key === order),
      'the bank has paid',
      60000,
    )
    await button(page, '取消运行').click()
    await page.getByText('件动作不会撤回').waitFor()
    await page.screenshot({ path: path.join(shots, 'cancel-dialog.png') })
    await button(page, '取消运行').click()
    await shows(page, '正在取消')
    assert.equal(await page.locator('main').getByText('已取消').count(), 0)
    await shows(page, '不要直接再发起一次', 60000)
    const body = await page.locator('main').innerText()
    assert.match(body, /结果待核对/)
    assert.doesNotMatch(body, /已失败|重试/)
    assert.equal(await statusOf(id), 'interrupted')
    const paid = (await facts()).effects.filter((one) => one.key === order)
    assert.equal(paid.length, 1)
    state.unknown = id
  },

  async 'an agent with a tool that reads'() {
    const page = await open(await device(), runs('reader'))
    const plan = { plan: [[['look', { n: 1 }]]], say: 'It is raining' }
    await start(page, JSON.stringify(plan))
    await answer(page)
    await shows(page, 'answer: It is raining', 40000)
  },

  // Without TLS a browser says less about where a request comes from, and
  // some of its functions are missing.
  async 'plain HTTP under another name'() {
    const context = await device()
    const host = 'pilot.invalid:4319'
    const sent = []
    // Nothing leaves this machine: the script hands each request to the site
    // under the name that the browser believes in.
    await context.route(`http://${host}/**`, async (route) => {
      const request = route.request()
      const { pathname, search } = new URL(request.url())
      const headers = { ...(await request.allHeaders()), host }
      if (pathname.startsWith('/api/v2/runs')) {
        sent.push([request.method(), headers])
        // A routed answer comes in one piece, so the page has to ask instead.
        if (pathname.endsWith('/stream')) return route.fulfill({ status: 429 })
      }
      const url = origin + pathname + search
      return route.fulfill({ response: await route.fetch({ url, headers }) })
    })
    const page = await context.newPage()
    await page.goto(`http://${host}${runs('trip')}`)
    assert.equal(await page.evaluate(() => window.isSecureContext), false)
    await start(page, 'Without TLS')
    await answer(page, 'Ira')
    await shows(page, 'Ira: [1][2][3] 113', 30000)
    for (const [method, headers] of sent) {
      assert.equal(headers['sec-fetch-site'], undefined)
      assert.equal(
        headers.origin,
        method === 'GET' ? undefined : `http://${host}`,
      )
    }
    assert.ok(sent.some(([method]) => method === 'POST'))
  },

  async 'eight pages'() {
    const context = await device()
    const pages = []
    const first = await open(context, runs('trip'))
    const id = await start(first, 'Many pages')
    pages.push(first)
    for (let count = 0; count < 7; count += 1)
      pages.push(await open(context, runs('trip', id)))
    for (const page of pages) await shows(page, '需要你填写')
    await answer(pages[7], 'Eve')
    for (const page of pages) await shows(page, 'Eve: [1][2][3] 113', 30000)
    const last = await start(await open(context, runs('trip')), 'And one more')
    const page = await open(context, runs('trip', last))
    await shows(page, '需要你填写')
    await button(page, '取消运行').click()
    await button(page, '取消运行').click()
    await shows(page, '运行已取消。', 40000)
  },
}

const exploring = (agent) => `/agent/${stage.agents[agent]}/explore?isNew=true`
const entries = (page) => page.getByRole('link', { name: '可靠运行' }).count()

/** A conversation of v1, from its question over its form to its answer. */
async function chat(page) {
  await page.locator('textarea').first().fill('Plan the trip')
  await page.locator('textarea').first().press('Enter')
  const field = page.locator('form input, [data-message-role] input').first()
  await field.waitFor({ timeout: 30000 })
  await field.fill('Finn')
  await button(page, '提交并继续').click()
  await page.getByText('Finn: ').first().waitFor({ timeout: 30000 })
}

/** Parts that need another version or another configuration, named explicitly. */
const others = {
  async 'the version before this one'() {
    const page = await open(await device(), exploring('trip'))
    await chat(page)
    assert.equal(await entries(page), 0)
    assert.deepEqual(page.problems, [])
  },

  async 'a site without reliable runs'() {
    await control('api', { do: 'stop' })
    await control('api', { do: 'start', enabled: false })
    try {
      const context = await device()
      const page = await open(context, exploring('trip'))
      await chat(page)
      assert.equal(await entries(page), 0)
      const direct = await open(context, runs('trip'))
      await shows(direct, '这里没有开启可靠运行')
      const list = await open(context, '/agents')
      await list.getByRole('button', { name: /trip/ }).last().waitFor()
      assert.deepEqual(
        [page, direct, list].flatMap((one) => one.problems),
        [],
      )
    } finally {
      await control('api', { do: 'stop' })
      await control('api', { do: 'start' })
    }
  },

  async 'taking it back'() {
    const context = await device()
    const page = await open(context, runs('trip'))
    const id = await start(page, 'Accepted before')
    await shows(page, '需要你填写')
    const before = (await facts()).runs.length
    // First nothing new is accepted. What was accepted goes on.
    await control('api', { do: 'stop' })
    await control('api', { do: 'start', agents: [] })
    const explore = await open(context, exploring('trip'))
    await explore.locator('textarea').first().waitFor()
    await explore.waitForTimeout(1500)
    assert.equal(await entries(explore), 0)
    const starter = await open(context, runs('trip'))
    await shows(starter, '没有加入可靠运行')
    await answer(page, 'Gus')
    await shows(page, 'Gus: [1][2][3] 113', 60000)
    // Then the worker goes, and at last the pages that show the runs.
    await control('kill', { name: state.worker })
    state.worker = ''
    const done = (await facts()).runs.find((run) => run.id === id)
    await control('api', { do: 'stop' })
    await control('api', { do: 'start', enabled: false })
    const late = await open(context, runs('trip', id))
    await shows(late, '看不到这个运行')
    await chat(await open(context, exploring('trip')))
    // And back again: the same runs, and nothing has been done twice.
    await control('api', { do: 'stop' })
    await control('api', { do: 'start' })
    const again = await open(context, runs('trip', id))
    await shows(again, 'Gus: [1][2][3] 113')
    const after = await facts()
    assert.equal(after.runs.length, before)
    assert.deepEqual(
      after.runs.find((run) => run.id === id),
      done,
    )
  },

  async looks() {
    const ids = {
      start: '',
      form: await control('run', { agent: 'trip', text: 'Plan the trip' }),
      done: (await facts()).runs.find((run) => run.status === 'completed').id,
      unknown: state.unknown,
    }
    for (const colorScheme of ['light', 'dark'])
      for (const width of [1280, 375]) {
        const context = await device({
          colorScheme,
          viewport: { width, height: width === 375 ? 740 : 800 },
        })
        for (const [name, id] of Object.entries(ids)) {
          if (id === undefined) continue
          const agent = name === 'unknown' ? 'bank' : 'trip'
          const page = await open(context, runs(agent, id))
          await shows(page, name === 'start' ? '每次都是一个独立' : '运行编号')
          if (name === 'form') await shows(page, '需要你填写')
          await page.waitForTimeout(400)
          const wide = await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
          assert.equal(wide, false, `${name} at ${width} scrolls sideways`)
          await page.screenshot({
            path: path.join(shots, `${name}-${colorScheme}-${width}.png`),
          })
          await page.close()
        }
        if (width === 375) {
          const page = await open(context, runs('trip'))
          await page.getByRole('button', { name: '显示运行列表' }).click()
          await page
            .getByRole('dialog')
            .getByText('Plan the trip')
            .first()
            .waitFor()
          await page.waitForTimeout(400)
          await page.screenshot({
            path: path.join(shots, `list-${colorScheme}-${width}.png`),
          })
        }
      }
  },

  async keyboard() {
    const page = await open(await device(), runs('trip'))
    const press = async (key, times = 1) => {
      for (let count = 0; count < times; count += 1)
        await page.keyboard.press(key)
    }
    const focused = () =>
      page.evaluate(() => {
        const one = document.activeElement
        return one?.getAttribute('aria-label') || one?.textContent || one?.id
      })
    const reach = async (what) => {
      for (let count = 0; count < 40; count += 1) {
        if ((await focused())?.trim() === what) return
        await press('Tab')
      }
      assert.fail(`Tab never reaches ${what}, last: ${await focused()}`)
    }
    await shows(page, '每次都是一个独立的运行')
    await page.locator('main textarea').focus()
    await page.keyboard.type('Only keys')
    await reach('开始运行')
    await press('Enter')
    await shows(page, '需要你填写')
    await reach('取消运行')
    await press('Enter')
    await page.getByRole('alertdialog').waitFor()
    await press('Escape')
    await page.getByRole('alertdialog').waitFor({ state: 'detached' })
    assert.equal((await focused())?.trim(), '取消运行')
    // An empty form says what is missing and puts the person there.
    await reach('提交')
    await press('Enter')
    await shows(page, '请填写这一项')
    await page.locator('main form input:focus').waitFor({ timeout: 2000 })
    await page.keyboard.type('Hal')
    await press('Enter')
    await shows(page, 'Hal: [1][2][3] 113', 60000)
  },
}

const state = { worker: '' }
async function until(check, what, timeout = 30000) {
  const end = Date.now() + timeout
  while (!(await check())) {
    assert.ok(Date.now() < end, `Not in time: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
}
const gone = (page, text, timeout) =>
  page
    .locator('main')
    .getByText(text)
    .first()
    .waitFor({ state: 'detached', timeout })

let failed = 0
try {
  state.worker = await control('worker', {})
  const chosen = Object.entries({ ...parts, ...others }).filter(([name]) =>
    only.length
      ? only.some((word) => name.includes(word))
      : !(name in others) || name === 'looks' || name === 'keyboard',
  )
  for (const [name, part] of chosen) {
    const begun = Date.now()
    try {
      await part()
      console.log('ok  ', name, `${Date.now() - begun} ms`)
    } catch (error) {
      failed += 1
      console.log('FAIL', name, '|', String(error.stack).slice(0, 700))
      const pages = browser.contexts().flatMap((context) => context.pages())
      const page = pages.at(-1)
      if (page) {
        console.log('  at', page.url())
        console.log(
          '  text:',
          (await page.locator('body').innerText()).slice(0, 600),
        )
        await page.screenshot({
          path: path.join(shots, `failed-${failed}.png`),
        })
      }
    }
    network.switch('open')
    for (const context of browser.contexts()) {
      // A page may just be asking for something.
      for (const place of [context, ...context.pages()])
        await place.unrouteAll({ behavior: 'ignoreErrors' })
      await context.close()
    }
    // A part that failed may have left a worker that hangs on to its runs.
    for (const name of Object.keys((await facts()).reached))
      await control('kill', { name }).catch(() => undefined)
    state.worker ||= await control('worker', {})
  }
} finally {
  await browser.close()
  relay.close()
  network.switch('cut')
  await new Promise((resolve) => server.httpServer.close(resolve))
  if (state.worker) await control('kill', { name: state.worker })
}
process.exit(failed ? 1 : 0)

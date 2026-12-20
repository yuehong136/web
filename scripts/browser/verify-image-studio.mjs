/**
 * Companion to MultiRAG tests/acceptance/test_image_studio_web.py.
 * The test owns the loopback API and supplies a disposable JWT via stdin.
 * Never attach that JWT to a browser page, screenshot, command line or log.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { verifySeries } from './verify-image-series.mjs'
import { verifyEdits } from './verify-image-edits.mjs'
import { installWorkspaceFixtures } from './workspace-fixtures.mjs'

const { base, token, dir, scenario } = JSON.parse(fs.readFileSync(0, 'utf8'))
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.ok(
  ['delivery', 'editing', 'batch', 'recovery', 'templates', 'series'].includes(
    scenario,
  ) && token,
)
assert.ok(fs.existsSync('dist/index.html'), 'Build the Web client first')
const events = [],
  errors = [],
  checks = []
let page,
  previewGate,
  browser,
  attempts = 0
const server = await preview({
  configFile: false,
  envFile: false,
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0 },
})
const url = 'http://127.0.0.1:' + server.httpServer.address().port

async function open(locale, mode, width, height) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    locale,
    hasTouch: true,
    acceptDownloads: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  await ctx.route('**/*', (r) =>
    new URL(r.request().url()).origin === url ? r.continue() : r.abort(),
  )
  await installWorkspaceFixtures(ctx)
  await ctx.addInitScript(
    ({ locale, mode }) => {
      localStorage.setItem('i18n_language', locale)
      localStorage.setItem(
        'appearance',
        JSON.stringify({
          preset: 'studio',
          mode,
          density: 'comfortable',
          textScale: 1,
          motion: 'reduced',
        }),
      )
    },
    { locale, mode },
  )
  await ctx.route(
    /\/api\/v1\/(?:image-artworks|image-generations|documents\/runtime|models(?:\?|$))/,
    async (route) => {
      const req = route.request(),
        u = new URL(req.url())
      if (req.method() === 'OPTIONS')
        return route.fulfill({
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-methods': 'GET,POST,DELETE,PUT,PATCH',
            'access-control-allow-headers': '*',
          },
        })
      const name =
        req.method() + ' ' + u.pathname.replaceAll(/[a-f0-9]{32}/g, 'id')
      const series = name.endsWith('/series/id/runs')
      if (
        series &&
        (scenario !== 'series' || req.postDataJSON().max_calls !== 0)
      ) {
        errors.push('Unexpected series operation')
        return route.abort()
      }
      const run = !series && name.endsWith('/runs')
      if (run) attempts += req.postDataJSON().targets.length
      if (
        (run && (!['batch', 'recovery'].includes(scenario) || attempts > 2)) ||
        name === 'POST /api/v1/image-generations' ||
        (name.endsWith('/background-runs') &&
          ++attempts > (scenario === 'delivery' ? 1 : 0))
      ) {
        errors.push('Unexpected model operation')
        return route.abort()
      }
      if (previewGate && name.endsWith('/plans')) await previewGate.promise
      const response = await route.fetch({
        url: base + u.pathname + u.search,
        headers: { ...req.headers(), authorization: 'Bearer ' + token },
        maxRedirects: 0,
      })
      events.push({ name, status: response.status() })
      if (
        !response.ok() &&
        !(
          ['editing', 'recovery'].includes(scenario) &&
          req.method() === 'PATCH' &&
          response.status() === 412
        )
      )
        errors.push(name + ' ' + response.status())
      if (scenario === 'recovery' && run && response.ok())
        return route.abort('connectionreset')
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'access-control-allow-origin': '*',
          'access-control-expose-headers':
            'Content-Type,Content-Length,Content-Disposition,ETag',
        },
      })
    },
  )
  page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.name))
  await page.goto(url + '/images', { waitUntil: 'domcontentloaded' })
  return page
}
const btn = (name, scope = page) =>
  scope.getByRole('button', { name, exact: true })
const text = (name) => page.getByText(name, { exact: true })
const act = async (name, scope = page) => btn(name, scope).first().click()
async function snap(name) {
  await page.evaluate(() => document.fonts.ready)
  await delay(150)
  await page.screenshot({
    path: dir + '/' + name + '.png',
    animations: 'disabled',
  })
  const viewport = page.viewportSize()
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    name + ' overflow',
  )
  checks.push({ name, viewport, route: new URL(page.url()).pathname })
}
async function proof() {
  await page.locator('.layout-art img').waitFor({ timeout: 20000 })
  await page
    .locator('.layout-progress')
    .waitFor({ state: 'hidden', timeout: 25000 })
}
async function checkBoardPreviews() {
  const images = page.locator('.layout-mini img')
  await images.nth(2).waitFor()
  const previews = await images.evaluateAll(async (nodes) =>
    Promise.all(
      nodes.map(async (image) => {
        await image.decode()
        return {
          fit: getComputedStyle(image).objectFit,
          visible:
            image.clientWidth <= image.parentElement.clientWidth &&
            image.clientHeight <= image.parentElement.clientHeight,
        }
      }),
    ),
  )
  assert.equal(previews.length, 3)
  assert.ok(previews.every((p) => p.fit === 'contain' && p.visible))
  const swatch = page.getByLabel('共享标题颜色', { exact: true })
  const bounds = await swatch.boundingBox()
  assert.ok(bounds && bounds.width >= 24 && bounds.height >= 24)
  return swatch
}
async function studio(english = false) {
  await page
    .getByRole('radio', {
      name: english ? 'My artworks' : '我的作品',
      exact: true,
    })
    .first()
    .click({ timeout: 15000 })
  await page.locator('.work-card').filter({ hasText: 'FORGE' }).first().click()
  await page.locator('.work-stage canvas').first().waitFor({ timeout: 15000 })
  await page.locator('.work-loading').waitFor({ state: 'hidden' })
}
async function templates() {
  await open('en-US', 'light', 1280, 720)
  await studio(true)
  const box = (name) => page.getByRole('textbox', { name, exact: true })
  const toggle = (name) =>
    page.getByRole('checkbox', { name, exact: true }).click()
  await act('My templates')
  await act('Save as template')
  await page.getByRole('textbox', { name: /Template name/ }).fill('Autumn')
  await toggle('Add Date')
  assert.ok(await btn('Save as template').isDisabled())
  await box('Enter Date').fill('09.21')
  await snap('31-template')
  const dialog = page.getByRole('dialog', { name: 'Save as template' })
  assert.ok(
    await dialog.evaluate((node) => {
      const rect = node.getBoundingClientRect()
      const footer = node.querySelector('footer')?.getBoundingClientRect()
      return (
        footer && footer.bottom <= rect.bottom + 1 && rect.bottom <= innerHeight
      )
    }),
    'The submit action must be visible on short screens',
  )
  await act('Save as template')
  await text('1 protected layer').waitFor()
  if (scenario === 'series')
    return verifySeries({ page, act, btn, snap, studio, open, dir, events })
  await act('Apply template “Autumn”')
  const title = box('Headline')
  await proof()
  assert.equal(await title.inputValue(), 'FORGE')
  await page.getByRole('combobox', { name: 'Artboard object' }).click()
  await page.getByRole('option', { name: 'Layer 2' }).click()
  await page.getByText(/This object is protected/).waitFor()
  assert.equal(
    await page.locator('.layout-target:not(.template-target)').count(),
    0,
  )
  await title.fill('CIDER')
  await title.blur()
  await title.fill('GOLD')
  await act('Undo')
  assert.equal(await title.inputValue(), 'CIDER')
  await act('Redo')
  await act('Wide 16:9')
  await act('Edit Headline on Wide only')
  await title.fill('SALE')
  await act('Square 1:1')
  assert.equal(await title.inputValue(), 'GOLD')
  await act('Wide 16:9')
  assert.equal(await title.inputValue(), 'SALE')
  await act('Restore shared Headline on Wide')
  assert.equal(await title.inputValue(), 'GOLD')
  await box('Date').fill('10.01')
  await toggle('Include Story 9:16')
  await proof()
  await snap('32-filled')
  await act('Save versions (2)')
  await btn('Open Wide').waitFor({ timeout: 25000 })
  await act('Close', page.locator('.work-studio'))
  await page.locator('.work-studio').waitFor({ state: 'hidden' })
  await open('zh-CN', 'dark', 390, 844)
  await studio()
  await act('恢复草稿')
  await btn('打开横版').waitFor({ timeout: 25000 })
  assert.equal(await box('标题').inputValue(), 'GOLD')
  assert.equal(await box('日期').inputValue(), '10.01')
  await snap('33-template-restored')
  assert.equal(events.filter((e) => e.name.endsWith('/derivations')).length, 1)
}

async function delivery() {
  await open('zh-CN', 'light', 1380, 920)
  await studio()
  const modal = page.locator('.work-studio')
  await snap('01-layers')
  await act('多尺寸排版', modal)
  await proof()
  const swatch = await checkBoardPreviews()
  await snap('02-layout')
  await page.getByRole('combobox', { name: '画板对象' }).click()
  await page.getByRole('option', { name: 'FORGE', exact: true }).click()
  await act('锁定「FORGE」')
  assert.ok(await swatch.isDisabled())
  await act('解锁「FORGE」')
  assert.ok(await swatch.isEnabled())
  await proof()
  await act('横版 16:9')
  await act('单独修改')
  const local = page.getByRole('textbox', { name: '横版独立标题', exact: true })
  const shared = page.getByRole('textbox', { name: '共享标题', exact: true })
  await local.fill('WIDE')
  await shared.fill('TOTAL')
  await proof()
  assert.equal(await local.inputValue(), 'WIDE')
  await snap('03-wide')
  await act('AI 换背景')
  await snap('04-ai')

  await page
    .getByRole('textbox', { name: '描述新背景' })
    .fill('Opaque studio backdrop without letters or foreground')
  await act('核对发送内容与费用')
  await page
    .getByText(/发送 0 张图片/)
    .first()
    .waitFor()
  await snap('05-offer')
  await btn('AI 换背景').click()
  await page.getByRole('checkbox', { name: '选入横版 16:9' }).click()
  await proof()
  await act('保存 2 个版本')
  await text('已保存 2 个新版本').waitFor({ timeout: 25000 })
  await snap('06-free')
  let zip = page.waitForEvent('download')
  await act('下载 PNG 压缩包')
  await (await zip).saveAs(dir + '/free.zip')
  assert.equal(
    events.filter((e) => e.name.endsWith('background-runs')).length,
    0,
  )
  await act('AI 换背景')
  await act('核对发送内容与费用')
  await page
    .getByText(/发送 0 张图片/)
    .first()
    .waitFor()
  await page
    .getByRole('button', { name: /同意按实际费用生成|确认生成 1 张背景/ })
    .click()
  await page.getByText('新背景', { exact: true }).waitFor({ timeout: 22000 })
  await proof()
  await btn('查看换景').waitFor()
  assert.equal(await btn('下载 PNG 压缩包').count(), 0)
  await snap('07-candidate')
  previewGate = Promise.withResolvers()
  const planning = page.waitForRequest('**/drafts/*/plans')
  await shared.fill('FINAL')
  const review = btn('用当前草稿预览')
  await Promise.all([planning, review.waitFor({ timeout: 20000 })])
  const guarded = await review.isDisabled()
  previewGate.resolve()
  previewGate = undefined
  await proof()
  assert.ok(guarded, 'A candidate decision must wait for the current preview')
  await review.click()
  await proof()
  await act('采用背景')
  await btn('恢复原背景').waitFor()
  await proof()
  await act('保存 2 个版本')
  await text('已保存 2 个新版本').waitFor({ timeout: 25000 })
  zip = page.waitForEvent('download')
  await act('下载 PNG 压缩包')
  await (await zip).saveAs(dir + '/applied.zip')
  await snap('08-final')
  assert.equal(
    events.filter((e) => e.name.endsWith('background-runs')).length,
    1,
  )

  await page.reload({ waitUntil: 'domcontentloaded' })
  await act('回到换景草稿')
  await text('此草稿已保存 2 个版本').waitFor({ timeout: 25000 })
  await btn('下载 PNG 压缩包').waitFor()
  await snap('09-resume')
  zip = page.waitForEvent('download')
  await act('下载 PNG 压缩包')
  await (await zip).saveAs(dir + '/reopened.zip')
  assert.deepEqual(
    fs.readFileSync(dir + '/applied.zip'),
    fs.readFileSync(dir + '/reopened.zip'),
  )
  assert.equal(events.filter((e) => e.name.endsWith('/derivations')).length, 2)
  assert.equal(
    events.filter((e) => e.name.endsWith('/background-runs')).length,
    1,
  )

  await act('打开竖版')
  await page.locator('.work-loading').waitFor({ state: 'hidden' })
  await act('编辑文字')
  const editor = page.getByRole('dialog', { name: '编辑文字', exact: true })
  const field = editor.getByRole('textbox', {
    name: '输入文字，换行会保留',
    exact: true,
  })
  const confirm = btn('应用文字', editor)
  const image = editor.getByRole('img', { name: '预览文字' })
  await image.waitFor()
  assert.equal(await field.inputValue(), 'FINAL')
  assert.ok(await confirm.isDisabled())
  const previous = await image.getAttribute('src')
  await field.dispatchEvent('compositionstart')
  await field.fill('HELLO')
  await delay(400)
  assert.ok(await confirm.isDisabled())
  await field.dispatchEvent('compositionend')
  await image.waitFor()
  assert.notEqual(await image.getAttribute('src'), previous)
  assert.ok(await confirm.isEnabled())
  await snap('10-text-preview')
  await act('取消', editor)
  await editor.waitFor({ state: 'hidden' })
  assert.ok(await btn('编辑文字').evaluate((e) => e === document.activeElement))
}
async function editing() {
  await open('zh-CN', 'light', 1280, 900)
  await studio()

  await act('V2 拆分图层')
  await btn('图层 1').waitFor()
  await page.locator('.work-loading').waitFor({ state: 'hidden' })
  const box = await page.locator('.work-paper').boundingBox()
  const click = (x, y) =>
    page.mouse.click(
      box.x + (x * box.width) / 768,
      box.y + (y * box.height) / 512,
    )
  const picked = async (label) =>
    assert.equal(
      await btn(label).getAttribute('aria-pressed'),
      'true',
      label + ' must be selected',
    )

  await click(196, 112)
  await picked('图层 2')

  await click(169, 99)
  await picked('图层 1')

  await click(196, 112)
  await act('切换重叠图层')
  await picked('图层 1')
  await page.keyboard.down('Alt')
  await click(196, 112)
  await page.keyboard.up('Alt')
  await picked('图层 2')

  await page.touchscreen.tap(
    box.x + (196 * box.width) / 768,
    box.y + (112 * box.height) / 512,
  )
  await picked('图层 2')
  await page.keyboard.press('ArrowRight')
  await act('撤销')
  await act('隐藏图层 2')
  await click(196, 112)
  await picked('图层 1')
  await act('显示图层 2')
  await click(196, 112)
  await picked('图层 2')
  await page.mouse.move(
    box.x + (196 * box.width) / 768,
    box.y + (112 * box.height) / 512,
  )
  await page.mouse.down()
  await page.mouse.move(
    box.x + (210 * box.width) / 768,
    box.y + (125 * box.height) / 512,
    { steps: 12 },
  )
  await page.mouse.up()
  await act('撤销')
  await click(196, 112)
  await picked('图层 2')
  await act('锁定「图层 2」')

  await click(196, 112)
  await picked('图层 1')
  await btn('解锁「图层 2」').waitFor()
  await page
    .getByText(/草稿已同步/)
    .first()
    .waitFor()
  await snap('11-alpha-locked')
  await act('V3 主图 图层排版')
  await act('多尺寸排版')
  await proof()
  await act('竖版 9:16')
  await act('安全区')
  await page.locator('.layout-target').focus()
  await page.keyboard.press('Shift+ArrowLeft')
  await proof()
  const a = page
  await open('zh-CN', 'dark', 390, 844)
  const b = page
  await studio()
  await act('恢复草稿')
  await page
    .getByText(/草稿已同步/)
    .first()
    .waitFor()
  await act('多尺寸排版')
  await proof()
  await act('竖版 9:16')
  await checkBoardPreviews()
  await snap('12-mobile-draft')
  await a.getByRole('textbox', { name: '共享标题', exact: true }).fill('ALPHA')
  await a
    .locator('.layout-progress')
    .waitFor({ state: 'hidden', timeout: 25000 })
  await b.getByRole('textbox', { name: '共享标题', exact: true }).fill('BETA')
  await btn('另存草稿').waitFor({ timeout: 15000 })
  await snap('13-conflict')
  await act('另存草稿')
  await proof()
  await page
    .getByText(/草稿已同步/)
    .first()
    .waitFor()
  assert.equal(
    await page
      .getByRole('textbox', { name: '共享标题', exact: true })
      .inputValue(),
    'BETA',
  )
  await act('关闭', b.locator('.work-studio'))
  await b.locator('.work-studio').waitFor({ state: 'hidden' })
  await b.locator('.work-card').first().click()
  await act('恢复草稿')
  await act('多尺寸排版')
  await proof()
  assert.equal(
    await page
      .getByRole('textbox', { name: '共享标题', exact: true })
      .inputValue(),
    'BETA',
  )
  await snap('14-fork-reopen')
  await b.reload({ waitUntil: 'domcontentloaded' })
  await act('从作品添加参考图')
  await page
    .locator('.finished-picker-grid button')
    .filter({ hasText: 'FORGE' })
    .click()
  await page.getByRole('button', { name: /V3 · 主图/ }).waitFor()
  await snap('15-reference')
  assert.equal(await page.locator('.finished-picker-grid button').count(), 3)
  await page.getByRole('button', { name: /V3 · 主图/ }).click()
  await btn('移除参考图 1').first().waitFor()
  await snap('16-selected')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await studio()
  await act('更多作品操作')
  await page.getByRole('menuitem', { name: '用作视频首帧' }).click()
  await page.waitForURL('**/videos?frame=*', { timeout: 20000 })
  await act('从绘画图库选择')
  await page.getByText('原始图片', { exact: true }).click()
  await page.locator('.finished-picker-grid button').first().waitFor()
  assert.equal(await page.locator('.finished-picker-grid button').count(), 1)
  await page
    .locator('.finished-picker')
    .getByRole('radio', { name: '我的作品', exact: true })
    .first()
    .click()
  await page
    .locator('.finished-picker-grid button')
    .filter({ hasText: 'FORGE' })
    .click()
  await page.getByRole('button', { name: /V3 · 主图/ }).waitFor()
  await snap('17-frame-picker')
  await page.getByRole('button', { name: /V3 · 主图/ }).click()
  await page.locator('.finished-picker').waitFor({ state: 'hidden' })
  await snap('18-frame-result')
  await open('en-US', 'dark', 320, 710)
  await studio(true)
  await act('Resize & arrange')
  await proof()
  await snap('19-compact')
  await page.setViewportSize({ width: 820, height: 1030 })
  await act('Wide 16:9')
  await snap('20-tablet')
  assert.ok(!events.some((item) => item.name.endsWith('/background-runs')))
}

try {
  browser = await chromium.launch({
    headless: true,
    channel:
      process.env.BROWSER_CHANNEL ||
      (process.platform === 'darwin' ? 'chrome' : undefined),
  })
  if (scenario === 'templates' || scenario === 'series') await templates()
  else if (scenario === 'delivery') await delivery()
  else if (scenario === 'editing') await editing()
  else await verifyEdits({ scenario, events, open, studio, snap, btn, act })
  assert.deepEqual(errors, [])
  fs.writeFileSync(
    dir + '/result.json',
    JSON.stringify({ checks, events, attempts }, null, 2),
  )
} catch (error) {
  await page?.screenshot({ path: dir + '/failure.png' }).catch(() => {})
  throw error
} finally {
  await browser?.close()
  await server.close()
}

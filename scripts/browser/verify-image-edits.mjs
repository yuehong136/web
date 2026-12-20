// This companion runs only inside verify-image-studio with a disposable API.
// No vendor response, token, image data or prompt goes in the event log.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

function controls(page) {
  const canvas = page.locator('.edit-overlay')
  const button = (name, root = page) =>
    root.getByRole('button', { name, exact: true })
  const box = (name) => page.getByRole('textbox', { name, exact: true })
  const checkbox = (name) => page.getByRole('checkbox', { name, exact: true })
  const click = async (name, root) => button(name, root).first().click()
  async function hit(x, y, end, touch = false) {
    const r = await canvas.boundingBox()
    assert.ok(r && r.width > 50 && r.height > 50)
    const pos = (a, b) => [r.x + r.width * a, r.y + r.height * b]
    if (touch) return page.touchscreen.tap(...pos(x, y))
    if (!end) return page.mouse.click(...pos(x, y))
    await page.mouse.move(...pos(x, y))
    await page.mouse.down()
    await page.mouse.move(...pos(...end), { steps: 13 })
    await page.mouse.up()
  }
  async function saved() {
    await page
      .locator('.edit-sync')
      .filter({ hasText: /草稿已同步|Draft synced|Draft saved/ })
      .waitFor()
  }
  return { canvas, button, box, checkbox, click, hit, saved }
}

async function openEditor(
  env,
  locale = 'zh-CN',
  mode = 'light',
  width = 1440,
  height = 920,
) {
  const page = await env.open(locale, mode, width, height)
  await env.studio(locale === 'en-US')
  const c = controls(page)
  await c.click(locale === 'en-US' ? 'AI edits' : 'AI 标注编辑')
  await page.locator('.edit-overlay, .edit-image').first().waitFor()
  return { page, ...c }
}

async function prepare(env, c) {
  const { page, button, box, click, canvas, saved, hit } = c
  await box('整体要求').fill('Keep the typography')
  await hit(0.22, 0.24)
  await box('标注 1 的说明').fill('round')
  await hit(0.76, 0.28, undefined, true)
  await box('标注 2 的说明').fill('square')
  assert.equal(await canvas.locator('[data-mark]').count(), 2)
  await click('箭头')
  await hit(0.45, 0.75, [0.52, 0.6])
  await box('标注 3 的说明').waitFor()
  await click('撤销')
  assert.equal(await canvas.locator('[data-mark]').count(), 2)
  await click('重做')
  assert.equal(await canvas.locator('[data-mark]').count(), 3)
  await canvas.focus()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Delete')
  assert.equal(await canvas.locator('[data-mark]').count(), 2)
  await click('隐藏标注')
  assert.equal(await canvas.locator('[data-mark]').count(), 0)
  await click('显示标注')
  await click('放大')
  await click('适合窗口')
  await saved()
  await env.snap('01-two-pins')
  await click('复制方案')
  await page.getByRole('radio', { name: '仅改选区', exact: true }).click()
  const dialog = page.getByRole('alertdialog')
  await dialog.waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await canvas.locator('[data-mark]').count(), 2)
  await page.getByRole('radio', { name: '仅改选区', exact: true }).click()
  await dialog.getByRole('button').last().click()
  const feather = page.getByRole('slider', { name: '向内羽化', exact: true })
  assert.equal(await feather.inputValue(), '24')
  await feather.press('Home')
  await page.getByText('硬边', { exact: true }).waitFor()
  await feather.press('ArrowRight')
  assert.equal(await feather.inputValue(), '1')
  await feather.press('End')
  await box('整体要求').fill('green')
  await hit(0.9, 0.87, [0.58, 0.52])
  await box('标注 1 的说明').fill('rectangle')
  await click('画笔')
  await hit(0.84, 0.49, [0.89, 0.6])
  await click('橡皮')
  await hit(0.76, 0.69, [0.78, 0.73])
  await saved()
  await env.snap('02-mask')
  await click('添加版本')
  const add = page.getByRole('dialog', { name: '添加版本', exact: true })
  await click('选择 V1', add)
  await click('选择 V2', add)
  await add.getByRole('checkbox').click()
  await click('添加所选 · 2', add)
  await button('任务 4 · 严格选区').waitFor()
  assert.equal(await page.locator('.edit-note').count(), 3)
  await saved()
  await env.snap('03-versions')
  for (const n of [3, 4]) await c.checkbox('选入任务 ' + n).click()
  await click('任务 1 · 多点标注')
  assert.equal(await box('标注 1 的说明').inputValue(), 'round')
  await click('核对并预览 · 2')
  const submit = button('确认发送 2 次请求')
  await submit.waitFor()
  assert.ok(await submit.isDisabled())
  const preview = page.locator('.edit-proof-list img')
  assert.equal(await preview.count(), 2)
  await page
    .getByText(/选区占 .+% · 向内羽化 64 px · 最终保存 1024 × 768/)
    .waitFor()
  for (const p of await preview.all()) await p.evaluate((node) => node.decode())
  await env.snap('04-review')
  assert.equal(env.events.filter((e) => e.name.endsWith('/runs')).length, 0)
  await page.keyboard.press('Escape')
  await submit.waitFor({ state: 'hidden' })
  assert.equal(env.events.filter((e) => e.name.endsWith('/runs')).length, 0)
  await click('核对并预览 · 2')
  const checks = page.locator('.edit-approval').getByRole('checkbox')
  await submit.waitFor()
  assert.equal(await checks.count(), 2)
  for (const mark of await checks.all()) await mark.click()
  assert.ok(await submit.isEnabled())
  await submit.dblclick()
}

async function batch(env) {
  const c = await openEditor(env)
  await prepare(env, c)
  const { page, button, click, checkbox } = c
  await button('任务 2 · 待采用').waitFor({ timeout: 26000 })
  await button('任务 1 · 待采用').waitFor()
  await click('任务 2 · 待采用')
  await page.locator('img.edit-image').waitFor()
  await env.snap('05-result')
  await click('原图')
  await click('编辑结果')
  await click('对比')
  await page.getByRole('slider').first().waitFor()
  await env.snap('06-compare')
  await page.keyboard.press('Escape')
  await checkbox('选入候选 2').click()
  await checkbox('选入候选 1').click()
  await click('采用所选 · 2')
  await button('任务 1 · 已采用').waitFor()
  await button('任务 2 · 已采用').waitFor()
  await env.snap('07-accepted')
  await click('草稿总用量')
  const usage = page.getByRole('dialog', { name: '草稿总用量', exact: true })
  await usage.locator('dd').first().waitFor()
  assert.deepEqual((await usage.locator('dd').allTextContents()).slice(0, 3), [
    '2',
    '2',
    '2',
  ])
  await env.snap('07-usage')
  await page.keyboard.press('Escape')
  await usage.waitFor({ state: 'hidden' })
  await click('打开新版本')
  await page.locator('.edit-body').waitFor({ state: 'hidden' })
  await page
    .locator('.work-index')
    .filter({ hasText: /^V[45]$/ })
    .first()
    .waitFor()
  await page.reload()
  await click('回到编辑草稿')
  await button('任务 1 · 已采用').waitFor()
  assert.equal(env.events.filter((e) => e.name.endsWith('/runs')).length, 1)
  assert.equal(
    env.events.filter((e) => e.name.endsWith('/decisions')).length,
    1,
  )
  const en = await openEditor(env, 'en-US', 'dark', 320, 710)
  await en.click('Task 3 · Masked edit')
  for (const [width, height, name] of [
    [320, 710, '08-small'],
    [390, 844, '09-mobile'],
    [820, 1030, '10-tablet'],
    [1366, 824, '11-dark'],
  ]) {
    await en.page.setViewportSize({ width, height })
    await delay(180)
    assert.ok(
      await en.page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.edit-tools,.edit-body,.edit-form,.edit-panel,.work-studio',
          ),
        ].every((n) => n.scrollWidth <= n.clientWidth + 1),
      ),
      name + ' panel overflow',
    )
    await env.snap(name)
  }
  assert.equal(env.events.filter((e) => e.name.endsWith('/runs')).length, 1)
}
async function recovery(env) {
  const c = await openEditor(env)
  const { page, box, click, button, saved, hit } = c
  await box('整体要求').fill('original')
  await hit(0.7, 0.31)
  await saved()
  const other = await openEditor(env, 'zh-CN', 'dark', 1024, 810)
  await other.saved()
  await box('整体要求').fill('first edit')
  await saved()
  await other.box('整体要求').fill('other draft')
  await other.button('另存草稿').waitFor()
  await env.snap('12-conflict')
  await other.click('另存草稿')
  await other.click('另存草稿', other.page.getByRole('alertdialog'))
  await other.saved()
  assert.equal(await other.box('整体要求').inputValue(), 'other draft')
  await other.page.context().close()
  await page.bringToFront()
  await click('复制方案')
  await saved()
  await click('核对并预览 · 2')
  const send = button('确认发送 2 次请求')
  await send.waitFor()
  await page.locator('.edit-approval').getByRole('checkbox').click()
  await send.click()
  await page
    .locator('.edit-approval')
    .getByRole('button', { name: '取消', exact: true })
    .click()
  await button('任务 1 · 待采用').waitFor({ timeout: 25000 })
  await click('任务 1 · 待采用')
  await click('检查标注')
  await box('整体要求').fill('after')
  await saved()
  await click('查看候选')
  await click('按原请求另存')
  await click('按原请求另存', page.getByRole('alertdialog'))
  await button('任务 1 · 已采用').waitFor()
  await click('任务 2 · 待采用')
  await click('丢弃候选')
  await click('丢弃候选', page.getByRole('alertdialog'))
  await button('任务 2 · 已丢弃').waitFor()
  await click('只重试这一项')
  await button('确认发送 1 次请求').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(env.events.filter((e) => e.name.endsWith('/runs')).length, 1)
}
export async function verifyEdits(env) {
  if (env.scenario === 'batch') await batch(env)
  else await recovery(env)
}

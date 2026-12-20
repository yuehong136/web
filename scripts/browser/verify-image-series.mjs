import assert from 'node:assert/strict'

export async function verifySeries({
  page,
  act,
  btn,
  snap,
  studio,
  open,
  dir,
  events,
}) {
  const view = page.locator('.series-studio')
  const scope = page.locator('.series-inspector')
  const edit = async (value, option, choose) => {
    await act('Edit Headline', scope)
    const dialog = page.getByRole('dialog', {
      name: 'Edit Headline',
      exact: true,
    })
    const input = dialog.getByRole('textbox')
    if (choose)
      await dialog.getByRole('radio', { name: choose, exact: true }).click()
    await input.fill(value)
    await act(option, dialog)
  }
  async function ready() {
    await view.locator('.series-thumb img').nth(5).waitFor({ timeout: 30000 })
    await view
      .locator('.series-actions button:enabled')
      .filter({ hasText: 'Review' })
      .waitFor()
  }
  async function fits(page) {
    const result = await page.locator('.series-studio').evaluate((node) => {
      const footer = node.querySelector('footer')?.getBoundingClientRect()
      return (
        footer &&
        footer.bottom <= innerHeight + 1 &&
        Array.from(
          node.querySelectorAll(
            '.series-body,.series-header,.series-footer,.series-inspector,.series-stage,.series-grid',
          ),
        ).every((e) => e.scrollWidth <= e.clientWidth + 1)
      )
    })
    assert.ok(result, 'series controls must fit the viewport')
  }
  await act('Create series from Autumn')
  await view.waitFor()
  await ready()
  await fits(page)
  await snap('40-start')
  await act('Import', view)
  const importing = page.getByRole('dialog', { name: 'Import rows' })
  const table = importing.getByRole('textbox')
  await table.fill(
    'Date\tRow name\tHeadline\n10.01\tNorth\tFERN\n10.02\tSouth\tSAGE',
  )
  await act('Match columns', importing)
  await importing.getByRole('cell', { name: 'SAGE' }).waitFor()
  await snap('41-mapping')
  await act('Import 2', importing)
  await ready()
  // Pin two published versions. Only the first row uses the old image.
  const shelf = page.getByRole('dialog', {
    name: 'Project assets',
    exact: true,
  })
  const background = scope.getByRole('combobox', { name: 'Row background' })
  await act('Manage', scope)
  for (const v of [1, 3]) {
    await act('Choose version', shelf)
    const picker = page.getByRole('dialog', {
      name: 'Choose version',
      exact: true,
    })
    await act(/^FORGE ·/, picker)
    await act(new RegExp('^V' + v + ' ·'), picker)
    await act('Pin to project', shelf)
    await shelf.getByText('FORGE · V' + v, { exact: true }).waitFor()
  }
  await act('Close', shelf)
  await background.click()
  await page.getByRole('option', { name: 'FORGE · V1 · Background' }).click()
  await ready()
  const plans = () => events.filter((e) => e.name.endsWith('/plans')).length
  const beforeUpgrade = plans()
  await act('Manage', scope)
  await act('Switch to V3', shelf)
  const compare = page.getByRole('alertdialog', {
    name: 'Switch from V1 to V3',
  })
  await compare.getByText('North', { exact: true }).waitFor()
  assert.equal(await compare.getByText('South', { exact: true }).count(), 0)
  await snap('41-upgrade')
  await act('Apply change', compare)
  await act('Close', shelf)
  await ready()
  assert.match(await background.innerText(), /V3/)
  assert.equal(
    plans(),
    beforeUpgrade + 1,
    'only the changed row needs a new preview',
  )
  await act('Undo', view)
  await ready()
  assert.match(await background.innerText(), /V1/)
  await act('Undo', view)
  await ready()
  assert.doesNotMatch(await background.innerText(), /FORGE/)
  await act('North · Wide', view)
  await edit('NOVA', 'Only Wide', 'Only Wide')
  await ready()
  await act('North · Square', view)
  await edit('GOLD', 'Apply to 2')
  await ready()
  await act('North · Wide', view)
  await scope.getByText('NOVA', { exact: true }).waitFor()
  await act('Edit Headline', scope)
  await act('Relink text')
  await scope.getByText('GOLD', { exact: true }).waitFor()
  await act('Undo', view)
  await scope.getByText('NOVA', { exact: true }).waitFor()
  await ready()
  await snap('42-independent')
  // An independent headline moved off the canvas should take the user to
  // position controls. Repairing geometry must not discard the local copy.
  const horizontal = scope.getByRole('slider', { name: 'Horizontal' })
  await horizontal.press('Home')
  const fix = btn('Fix 1', view)
  await fix.waitFor()
  await act('Review', view)
  await act('Inspect North · Wide')
  await page.waitForFunction(() =>
    document.activeElement?.matches(
      '.series-inspector input[type=range], .series-inspector [role=slider]',
    ),
  )
  assert.equal(
    await page.getByRole('dialog', { name: 'Edit Headline' }).count(),
    0,
  )
  await act('Relink position', scope)
  await scope.getByText('NOVA', { exact: true }).waitFor()
  await ready()
  await fix.waitFor({ state: 'hidden' })
  const checks = events.filter((e) => e.name.endsWith('/plans')).length
  await view
    .getByRole('checkbox', { name: 'Include North · Square', exact: true })
    .click()
  await ready()
  await view
    .getByRole('checkbox', { name: 'Include North · Square', exact: true })
    .click()
  await ready()
  assert.equal(
    events.filter((e) => e.name.endsWith('/plans')).length,
    checks,
    'selection is not a render change',
  )
  await act('Review', view)
  await btn('Deliver 6').waitFor()
  await snap('43-review')
  await act('Deliver 6')
  const receipt = page.getByRole('dialog', { name: 'Deliveries', exact: true })
  await btn('ZIP · 6', receipt).waitFor({ timeout: 45000 })
  await receipt.getByText('Delivered · 6 / 6', { exact: true }).waitFor()
  await snap('44-results')
  const download = async (name, file) => {
    const waiting = page.waitForEvent('download')
    await act(name, receipt)
    const item = await waiting
    await item.saveAs(dir + '/' + file)
  }
  await download('ZIP · 6', 'series.zip')
  await download(/^Download North · Square/, 'single.png')
  await act('Back to editor', receipt)
  await act('Close', view)
  await view.waitFor({ state: 'hidden' })
  const mobile = await open('zh-CN', 'dark', 390, 844)
  await studio()
  await act('个人模板')
  await act('继续编辑「Autumn」')
  await mobile.locator('.series-focus img').waitFor({ timeout: 30000 })
  await mobile.getByRole('radio', { name: '横版', exact: true }).click()
  await mobile
    .locator('.series-inspector')
    .getByText('NOVA', { exact: true })
    .waitFor()
  await fits(mobile)
  await snap('45-mobile')
  await mobile.getByRole('radio', { name: '全览', exact: true }).click()
  await mobile.locator('.series-thumb img').nth(5).waitFor()
  await fits(mobile)
  await snap('46-grid')
  assert.equal(
    events.filter((e) => e.name.endsWith('/series/id/runs')).length,
    1,
  )
}

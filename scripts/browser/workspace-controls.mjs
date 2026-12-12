import assert from 'node:assert/strict'
import { openProfiledPage } from './perf-page.mjs'

async function focused(page, control) {
  await page.waitForFunction(
    (node) => node.isConnected && node === document.activeElement,
    await control.elementHandle(),
    { timeout: 3000 },
  )
}

export async function selectFixtureApp(page) {
  await page
    .getByRole('button', { name: 'Select connectors or apps', exact: true })
    .click()
  // Recent work has a button with the same title behind the picker.
  const picker = page.locator('[data-home-picker]')
  await picker.getByRole('button', { name: 'Apps', exact: true }).click()
  await picker
    .getByRole('button', { name: /^Research assistant(?:\s|$)/ })
    .and(picker.locator('[data-picker-item]'))
    .click()
  await picker.waitFor({ state: 'hidden' })
}

export async function verifyComposerControls(
  page,
  { input, output, state, checks },
) {
  const draft = await input.inputValue()
  const sent = state.completions
  const model = page
    .locator('button[role="combobox"]')
    .filter({ hasText: 'fixture-model' })
  await model.click()
  const find = page.locator('[data-command] input[role="combobox"]')
  await focused(page, find)
  await find.fill('fixture')
  await page.getByRole('option').filter({ hasText: 'fixture-model' }).waitFor()
  await find.press('Enter')
  await focused(page, model)
  await find.waitFor({ state: 'hidden' })
  checks.push(
    'The model menu focuses search, selects by keyboard and returns to its trigger',
  )

  await input.focus()
  const palette = page.locator('[data-command-palette]')
  const search = palette.getByRole('combobox')
  await page.keyboard.press('Control+k')
  await focused(page, search)
  const active = palette.locator('[role="radio"][aria-checked="true"]')
  const initial = await active.textContent()
  await search.press('Tab')
  assert.notEqual(await active.textContent(), initial)
  await search.press('Shift+Tab')
  assert.equal(await active.textContent(), initial)
  await search.fill('no_such_entry_9372')
  await search.press('Enter')
  await focused(page, search)
  await search.press('Escape')
  await palette.waitFor({ state: 'hidden' })
  await focused(page, input)

  await page.keyboard.press('Meta+k')
  await focused(page, search)
  await search.fill('theme')
  await palette.locator('[role="option"][data-highlighted]').waitFor()
  await search.press('ArrowDown')
  const next = palette.locator('[role="option"][data-highlighted]')
  assert.equal(await next.getAttribute('data-value'), 'theme dark')
  await page.screenshot({ path: `${output}/command-palette-en.png` })
  await search.press('Enter')
  await page.waitForFunction(
    () => document.documentElement.dataset.theme === 'dark',
  )
  await focused(page, input)
  assert.equal(await input.inputValue(), draft)
  assert.equal(state.completions, sent)
  checks.push(
    'Ctrl/Meta K preserve the draft through scope changes, empty Enter, Escape and a keyboard theme command',
  )
}

export async function verifyCitationPreview(
  page,
  { marker, input, checks, output },
) {
  await input.focus()
  const draft = await input.inputValue()
  const card = page.locator('[data-citation-card]')
  await marker.hover()
  await card.waitFor()
  await focused(page, input)
  await page.mouse.move(1, 1)
  await card.waitFor({ state: 'hidden' })
  await focused(page, input)
  await marker.hover()
  await card.waitFor()
  await marker.click()
  await page.mouse.move(1, 1)
  // Stay away longer than the 200 ms hover-close interval.
  await page.waitForTimeout(350)
  assert.ok(await card.isVisible())
  await page.screenshot({ path: `${output}/citation-pinned-en.png` })
  await page.keyboard.press('Escape')
  await card.waitFor({ state: 'hidden' })
  await focused(page, marker)
  await marker.press('Enter')
  await card.waitFor()
  await page.waitForFunction(() =>
    document
      .querySelector('[data-citation-card]')
      ?.contains(document.activeElement),
  )
  await page.keyboard.press('Escape')
  await card.waitFor({ state: 'hidden' })
  await focused(page, marker)
  assert.equal(await input.inputValue(), draft)
  checks.push(
    'Passive citation previews keep the draft focused. Pointer pinning and keyboard activation survive pointer exit and return focus on Escape',
  )
}

export async function verifyLoginControls(
  browser,
  { baseURL, output, checks },
) {
  const { context, page, pageErrors } = await openProfiledPage(browser, {
    auth: false,
  })
  try {
    page.setDefaultTimeout(8000)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${baseURL}/auth/login`)
    const language = page.locator('[data-auth-frame] select')
    await language.selectOption('zh-CN')
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN')
    await page.reload()
    await page.waitForFunction(() => document.documentElement.lang === 'zh-CN')
    assert.equal(await language.inputValue(), 'zh-CN')
    await language.focus()
    // The native popup consumes ArrowDown on macOS. Typeahead selects
    // English directly, without a platform-specific popup.
    await language.press('e')
    await page.waitForFunction(() => document.documentElement.lang === 'en-US')
    assert.equal(await language.inputValue(), 'en-US')
    await page.screenshot({ path: `${output}/login-mobile-en.png` })
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    assert.deepEqual(pageErrors, [])
    checks.push(
      'Login keeps the selected language across reloads and supports native keyboard changes at 390px',
    )
  } finally {
    await context.close()
  }
}

export async function verifyChartControls(page, chart, checks) {
  await chart.click()
  const image = page.locator('[data-artifact-panel] img')
  await image.waitFor()
  await image.evaluate((node) => node.decode())
  const selected = page.locator(
    '[data-workspace-detail] [role="tab"][aria-selected="true"]',
  )
  const artifacts = selected.filter({ hasText: 'Artifacts' })
  await focused(page, artifacts)
  await page.keyboard.press('ArrowLeft')
  await focused(page, selected.filter({ hasText: 'All chunks' }))
  await page.keyboard.press('ArrowRight')
  await focused(page, artifacts)
  const imageUrl = await image.getAttribute('src')
  await page
    .getByRole('button', { name: 'Return to answer', exact: true })
    .click()
  await page.locator('[data-artifact-panel]').waitFor({ state: 'detached' })
  assert.ok(
    await page.evaluate(
      (url) => window.__workspaceFixtureEvidence.revokedUrls.includes(url),
      imageUrl,
    ),
  )
  await focused(page, chart)
  await chart.click()
  await page.locator('[data-artifact-panel] img').waitFor()
  const scopedImageUrl = await page
    .locator('[data-artifact-panel] img')
    .getAttribute('src')
  await selectFixtureApp(page)
  await page.locator('[data-artifact-panel]').waitFor({ state: 'detached' })
  assert.ok(
    await page.evaluate(
      (url) => window.__workspaceFixtureEvidence.revokedUrls.includes(url),
      scopedImageUrl,
    ),
  )
  checks.push(
    'Chart opens on its keyboard-accessible tab. Closing returns focus to its card. Closing and changing scope both release the blob URL.',
  )
}

import assert from 'node:assert/strict'
import { openProfiledPage } from './perf-page.mjs'
import { installWorkspaceFixtures } from './workspace-fixtures.mjs'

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

export async function verifyDraftContext(page, input) {
  const draftScope = page.locator('[data-context-stage="selected"]')
  await draftScope.waitFor()
  await draftScope.scrollIntoViewIfNeeded()
  const start = await input.boundingBox()
  await draftScope.press('Space')
  const scopeCard = page.locator('[data-context-card="selected"]')
  assert.match(await scopeCard.innerText(), /Research library/)
  assert.match(await scopeCard.innerText(), /Set by the app/)
  assert.equal(
    await scopeCard.locator('[data-context-origin="inherited"] button').count(),
    0,
  )
  assert.ok(
    await scopeCard.locator('[data-context-availability="unknown"]').count(),
  )
  const end = await input.boundingBox()
  assert.ok(
    start && end && Math.abs(start.y - end.y) < 1,
    'Opening the draft context moved the input',
  )
  await page.keyboard.press('Escape')
  await scopeCard.waitFor({ state: 'hidden' })
  await focused(page, draftScope)
}

export async function verifySubmittedContext(page) {
  // The question and answer share a snapshot. Open it from the model row
  // once and verify it still includes what the application inherited.
  const snapshot = page.locator('[data-context-stage="submitted"]')
  assert.equal(await snapshot.count(), 1)
  assert.equal(await snapshot.locator('[data-answer-identity]').count(), 1)
  assert.equal(
    await page
      .locator('[data-message-role="user"] [data-context-stage]')
      .count(),
    0,
  )
  await snapshot.press('Enter')
  const receipt = page.locator('[data-context-card="submitted"]')
  assert.match(await receipt.innerText(), /Submitted with this turn/)
  assert.match(await receipt.innerText(), /Research library/)
  assert.ok(
    await receipt.locator('[data-context-availability="unknown"]').count(),
  )
  assert.equal(await receipt.locator('li button').count(), 0)
  assert.match(
    await receipt.locator('[data-context-activity] button').innerText(),
    /Retrieved 1 chunk, cited 1/,
  )
  await page.keyboard.press('Escape')
  await receipt.waitFor({ state: 'hidden' })
  assert.equal(await snapshot.getAttribute('aria-expanded'), 'false')
  await focused(page, snapshot)
}

/** Both rows must have their actual height before a touch hits the answer. */
export async function verifyLandscapeContext(browser, { baseURL, checks }) {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    locale: 'en-US',
    reducedMotion: 'reduce',
  })
  try {
    await installWorkspaceFixtures(context)
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    let calls = 0
    await page.route(/\/completions?$/, (route) => {
      calls++
      return route.fulfill({
        contentType: 'text/event-stream',
        body: [{ answer: 'Payment is due in 30 days.', final: true }, true]
          .map((data) => `data: ${JSON.stringify({ retcode: 0, data })}\n\n`)
          .join(''),
      })
    })
    await page.goto(`${baseURL}/home`)
    await selectFixtureApp(page)
    const draft = page.locator('textarea[aria-label]').first()
    await draft.fill('When is payment due?')
    await draft.press('Enter')
    await page.locator('[data-run-phase="completed"]').first().waitFor()
    const trigger = page.locator('[data-context-stage="submitted"]')
    await trigger.tap()
    const card = page.locator('[role="dialog"] [data-context-card="submitted"]')
    assert.match(await card.innerText(), /Research library/)
    await page.keyboard.press('Escape')
    await card.waitFor({ state: 'hidden' })
    await focused(page, trigger)
    assert.equal(calls, 1)
    assert.deepEqual(errors, [])
    checks.push(
      'One tap opens the completed answer context at 844 × 390 without resubmitting',
    )
  } finally {
    await context.close()
  }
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
  // Asking is the only thing left to do, but never while an IME composes.
  await palette
    .locator('[role="option"][data-highlighted][data-value="ask"]')
    .waitFor()
  await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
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
    'Ctrl/Meta K preserve the draft through scope changes, a composing Enter, Escape and a keyboard theme command',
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
  assert.equal(
    await page
      .locator('[data-slot="hover-card-content"] [data-citation-card]')
      .count(),
    1,
  )
  assert.equal(await page.locator('[data-citation-close]').count(), 0)
  await focused(page, input)
  await page.mouse.move(1, 1)
  await card.waitFor({ state: 'hidden' })
  await focused(page, input)
  await marker.hover()
  await card.waitFor()
  // One press goes to the original beside the answer, by pointer or by key.
  // Nothing stays pinned over the text, and Escape leads back to the marker.
  const dock = page.locator('[data-workspace-detail]')
  for (const press of [() => marker.click(), () => marker.press('Enter')]) {
    await press()
    await dock.locator('.evidence-reader').waitFor()
    await page.mouse.move(1, 1)
    await card.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('[data-citation-close]').count(), 0)
    await page.waitForFunction(() =>
      document
        .querySelector('[data-workspace-detail]')
        ?.contains(document.activeElement),
    )
    await page.screenshot({ path: `${output}/citation-original-en.png` })
    await page.keyboard.press('Escape')
    await dock.waitFor({ state: 'detached' })
    await focused(page, marker)
  }
  assert.equal(await input.inputValue(), draft)
  checks.push(
    'Passive citation previews keep the draft focused. A click or Enter opens the original beside the answer without pinning a card. Escape returns focus to the marker',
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

/** Check real geometry at reading width as well as keyboard focus after the jump. */
export async function verifyReturnToLatest(page, checks) {
  const viewport = page.viewportSize()
  const log = page.getByRole('log').first()
  const jump = page.locator('[data-chat-jump-to-latest]').first()
  try {
    await page.setViewportSize({ width: 390, height: 710 })
    await log.evaluate((node) => node.scrollTo({ top: 0, behavior: 'instant' }))
    await jump.waitFor({ timeout: 4000 })
    const box = await log.boundingBox()
    const button = await jump.boundingBox()
    assert.ok(
      button.y >= box.y + box.height - 1,
      'Return control covers the answer',
    )
    await jump.press('Enter')
    await jump.waitFor({ state: 'hidden', timeout: 4000 })
    await focused(page, log)
    await page.waitForFunction(
      (node) =>
        node.firstElementChild.getBoundingClientRect().bottom <=
        node.getBoundingClientRect().bottom + 1,
      await log.elementHandle(),
      { timeout: 4000 },
    )
    checks.push(
      'Return to latest stays clear of a narrow answer and restores the reading focus at the end',
    )
  } finally {
    await page.setViewportSize(viewport)
  }
}

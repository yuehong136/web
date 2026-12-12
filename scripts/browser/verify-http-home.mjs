import { selectFixtureApp } from './workspace-controls.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { installWorkspaceFixtures } from './workspace-fixtures.mjs'

/** localhost is a secure context; use a routed HTTP host to exercise real limits. */
export async function verifyHttpHome(browser, { baseURL, output }) {
  const origin = 'http://web-fixture.invalid'
  const context = await browser.newContext({ locale: 'en-US' })
  const state = await installWorkspaceFixtures(context)
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    // The standard CI build uses localhost:8000; deployment builds can be same-origin.
    // Both API origins must reach the controlled fixture before static asset routing.
    if (
      /^\/(api\/)?v1\//.test(url.pathname) &&
      [origin, 'http://localhost:8000'].includes(url.origin)
    )
      return route.fallback()
    if (url.origin !== origin) return route.abort()
    const response = await route.fetch({
      url: `${baseURL}${url.pathname}${url.search}`,
    })
    return route.fulfill({ response })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  try {
    await page.goto(`${origin}/home`)
    const capabilities = await page.evaluate(() => ({
      secureContext: window.isSecureContext,
      nativeRandomUUID: typeof crypto.randomUUID,
      getRandomValues: typeof crypto.getRandomValues,
    }))
    assert.equal(capabilities.secureContext, false)
    assert.equal(capabilities.nativeRandomUUID, 'undefined')
    assert.equal(capabilities.getRandomValues, 'function')
    const input = page.locator('textarea[aria-label]').first()
    await input.waitFor()
    const welcome = page.locator('[data-home-composer="welcome"]')
    await welcome.getByText('fixture-model', { exact: true }).first().waitFor()
    await page
      .getByRole('button', { name: 'Compare options', exact: true })
      .click()
    assert.equal(
      await input.evaluate((el) => el === document.activeElement),
      true,
    )
    const draft = await input.inputValue()
    assert.match(draft, /Compare these options/)
    const cite = page.getByRole('button', { name: 'Cite sources', exact: true })
    await cite.click()
    assert.ok((await input.inputValue()).startsWith(draft + '\n\n'))
    assert.ok(await cite.isDisabled())
    assert.equal(state.completions, 0)
    await input.fill('')
    await selectFixtureApp(page)
    await page
      .getByRole('button', { name: 'Find evidence', exact: true })
      .waitFor()
    await input.fill('Check HTTP conversation IDs')
    await input.press('Enter')
    await page.locator('[data-run-phase="completed"]').last().waitFor()
    assert.equal(state.completions, 1)
    // A row that was just added is not rendered until the browser has seen
    // it on screen, and has no innerText before that: wait for the text.
    await page
      .locator('[data-message-role="assistant"]')
      .last()
      .getByText(/Evidence-backed answer/)
      .first()
      .waitFor()
    // A message row skips rendering while it is away from the view, and that
    // containment re-bases `position: fixed` inside it: a label rendered in
    // place lands far from its button and is cut off. No unit test sees this.
    const copy = page
      .locator('[data-message-role="assistant"]')
      .last()
      .getByRole('button', { name: 'Copy', exact: true })
      .last()
    const label = page.getByRole('tooltip').filter({ hasText: 'Copy' }).first()
    const measure = (card) => {
      const box = card.getBoundingClientRect()
      const trigger = document.activeElement.getBoundingClientRect()
      const hit = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      )
      return {
        painted: Boolean(hit && card.contains(hit)),
        gap: Math.round(
          Math.min(
            Math.abs(box.bottom - trigger.top),
            Math.abs(box.top - trigger.bottom),
          ),
        ),
      }
    }
    let tooltip = null
    // A scroll closes an open tooltip, and the thread can still be settling
    // on its latest message, so the label gets more than one chance to open.
    for (let attempt = 0; attempt < 4 && !tooltip; attempt++) {
      await page.waitForTimeout(400)
      await copy.focus()
      // Arrive by keyboard, which is what opens a tooltip on focus.
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      tooltip = await label
        .waitFor({ timeout: 1500 })
        .then(() => label.evaluate(measure))
        .catch(() => null)
    }
    assert.ok(tooltip, 'the tooltip of a focused answer action opens')
    assert.equal(tooltip.painted, true, 'the tooltip is not cut off')
    assert.ok(
      tooltip.gap <= 12,
      `the tooltip is ${tooltip.gap}px from its button`,
    )
    assert.deepEqual(errors, [])
    const result = {
      capabilities,
      checks: [
        'Authenticated Home renders on ordinary HTTP',
        'Scope reset and message IDs work without native randomUUID',
        'Controlled app completion reaches completed state',
        'A tooltip in an answer row is painted at its button',
      ],
      pageErrors: errors,
    }
    writeFileSync(
      `${output}/http-home.json`,
      `${JSON.stringify(result, null, 2)}\n`,
    )
    return result
  } catch (error) {
    await page
      .screenshot({ path: `${output}/http-home-failure.png` })
      .catch(() => {})
    writeFileSync(
      `${output}/http-home-failure.txt`,
      `${error.stack}\n${await page
        .locator('body')
        .innerText()
        .catch(() => '')}`,
    )
    throw error
  } finally {
    // A lazy chunk (the grammar of a code block in the answer) can still be
    // on its way through the route above when the checks are done.
    await context.unrouteAll({ behavior: 'ignoreErrors' })
    await context.close()
  }
}

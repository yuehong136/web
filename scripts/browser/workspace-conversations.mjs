import { selectFixtureApp } from './workspace-controls.mjs'
import assert from 'node:assert/strict'

const HISTORY = 'Historic answer without a terminal receipt.'

/** The open conversation is in the address, so a reload and Back find it. */
export async function verifyConversationAddress(page, { baseURL, checks }) {
  const at = (path) => page.waitForURL(`${baseURL}${path}`)
  const history = page.getByText(HISTORY)
  const welcome = page.locator('[data-home-composer="welcome"]')

  await page.goto(`${baseURL}/home`)
  await selectFixtureApp(page)
  const entries = await page.evaluate(() => window.history.length)
  const input = page.locator('textarea[aria-label]').first()
  await input.fill('Give this conversation an address')
  await input.press('Enter')
  await at('/home/fixture-app/fixture-conversation')
  await page.locator('[data-run-phase="completed"]').last().waitFor()
  assert.equal(await page.evaluate(() => window.history.length), entries)
  checks.push(
    'A new Home conversation gets its address in the same history entry while its answer goes on',
  )

  await page.getByRole('link', { name: 'Continue research' }).first().click()
  await at('/home/fixture-app/fixture-recent')
  await history.waitFor()
  await page.reload()
  await history.waitFor()
  assert.equal(await welcome.count(), 0)
  await page.getByRole('button', { name: 'New chat' }).first().click()
  await at('/home')
  await welcome.waitFor()
  await page.goBack()
  await at('/home/fixture-app/fixture-recent')
  await history.waitFor()
  assert.equal(await welcome.count(), 0)
  checks.push(
    'A Home conversation is a link, survives a reload and is found again with Back',
  )

  await page.goto(`${baseURL}/explore/fixture-app/fixture-recent`)
  await history.waitFor()
  await page.reload()
  await history.waitFor()
  assert.equal(
    await page
      .locator('[data-conversation][aria-current="true"]')
      .getAttribute('href'),
    '/explore/fixture-app/fixture-recent',
  )
  checks.push(
    'An Explore conversation is opened by its address and by a reload',
  )

  for (const surface of ['home', 'explore']) {
    await page.goto(`${baseURL}/${surface}/fixture-app/not%20an%20id`)
    const alert = page.locator('[data-conversation-unavailable]')
    await alert.waitFor()
    await alert.getByRole('button', { name: 'New chat' }).click()
    await at(`/${surface}`)
    await page.locator('textarea').first().waitFor()
  }
  checks.push(
    'An address that names no conversation says so and leads to a new one',
  )
}

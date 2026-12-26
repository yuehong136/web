// @vitest-environment jsdom

import { afterEach, expect, it } from 'vitest'
import { createTabGuard } from '@/lib/tab-guard'

const asksBeforeClosing = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

afterEach(() => {
  delete document.documentElement.dataset.clientRuntime
})

it('asks until the last owner of unsaved work is done', () => {
  const conversation = createTabGuard()
  const upload = createTabGuard()
  conversation(true)
  conversation(true)
  upload(true)
  conversation(false)
  expect(asksBeforeClosing()).toBe(true)
  upload(false)
  expect(asksBeforeClosing()).toBe(false)
})

it('can decide when the tab is about to close', () => {
  let unsaved = false
  const guard = createTabGuard(() => unsaved)
  guard(true)
  expect(asksBeforeClosing()).toBe(false)
  unsaved = true
  expect(asksBeforeClosing()).toBe(true)
  guard(false)
})

it('never keeps a desktop window from closing', () => {
  document.documentElement.dataset.clientRuntime = 'desktop'
  const guard = createTabGuard()
  guard(true)
  expect(asksBeforeClosing()).toBe(false)
  guard(false)
})

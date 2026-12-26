import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SkillFileTree } from '../skill-file-tree'

const files = [
  'SKILL.md',
  'docs/start.md',
  'examples/start.md',
  'docs/api/v2.json',
  'docs/api/参数 #1?.md',
  'LICENSE',
].map((path) => ({ path }))

let host: HTMLDivElement
let root: Root
const select = vi.fn()

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  select.mockClear()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

const show = (selected = 'SKILL.md', entries = files, prefix = '') =>
  act(async () =>
    root.render(
      <SkillFileTree
        files={entries}
        prefix={prefix}
        selected={selected}
        onSelect={select}
      />,
    ),
  )

const visible = () =>
  [...host.querySelectorAll('button')].filter((row) => !row.closest('[hidden]'))
const row = (path: string) => visible().find((button) => button.title === path)!
const current = () =>
  visible().filter((b) => b.getAttribute('aria-current') === 'true')
const press = async (key: string, init?: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  })
  await act(async () => {
    document.activeElement!.dispatchEvent(event)
  })
  return event.defaultPrevented
}

it('groups files in API order and reports the exact path without taking over selection', async () => {
  await show('docs/start.md')
  expect(visible().map((button) => button.title)).toEqual([
    'SKILL.md',
    'docs/',
    'docs/start.md',
    'docs/api/',
    'docs/api/v2.json',
    'docs/api/参数 #1?.md',
    'examples/',
    'examples/start.md',
    'LICENSE',
  ])
  expect(visible().every((button) => button.type === 'button')).toBe(true)
  expect(host.querySelector('button button')).toBeNull()
  const folder = row('docs/')
  expect(folder.getAttribute('aria-expanded')).toBe('true')
  const list = document
    .getElementById(folder.getAttribute('aria-controls')!)
    ?.querySelector('ul')
  expect(list?.getAttribute('aria-label')).toBe('docs')
  expect(list?.contains(row('docs/api/v2.json'))).toBe(true)
  expect(current()).toEqual([row('docs/start.md')])
  await act(async () => row('examples/start.md').click())
  expect(select).toHaveBeenCalledExactlyOnceWith('examples/start.md')
  expect(current()).toEqual([row('docs/start.md')])
  await show('examples/start.md')
  expect(current()).toEqual([row('examples/start.md')])
  await act(async () => row('docs/api/参数 #1?.md').click())
  expect(select).toHaveBeenLastCalledWith('docs/api/参数 #1?.md')
})

it('moves focus between visible disclosures and files without selecting a preview', async () => {
  await show()
  row('docs/').focus()
  await press('ArrowRight')
  expect(document.activeElement).toBe(row('docs/start.md'))
  await press('ArrowDown')
  expect(document.activeElement).toBe(row('docs/api/'))
  await press('ArrowLeft')
  expect(row('docs/api/').getAttribute('aria-expanded')).toBe('false')
  await press('ArrowDown')
  expect(document.activeElement).toBe(row('examples/'))
  await press('ArrowUp')
  await press('ArrowRight')
  expect(document.activeElement).toBe(row('docs/api/'))
  await press('ArrowRight')
  expect(document.activeElement).toBe(row('docs/api/v2.json'))
  await press('ArrowLeft')
  expect(document.activeElement).toBe(row('docs/api/'))
  await press('End')
  expect(document.activeElement).toBe(row('LICENSE'))
  await press('Home')
  expect(document.activeElement).toBe(row('SKILL.md'))
  expect(await press('ArrowDown', { altKey: true })).toBe(false)
  expect(await press('Tab')).toBe(false)
  expect(document.activeElement).toBe(row('SKILL.md'))
  expect(select).not.toHaveBeenCalled()
})

it('keeps explicit folds across refresh and reveals only the newly selected branch', async () => {
  await show('docs/api/v2.json')
  for (const path of ['docs/api/', 'docs/', 'examples/']) {
    await act(async () => row(path).click())
  }
  await show('docs/api/v2.json', [...files])
  expect(row('docs/').getAttribute('aria-expanded')).toBe('false')
  expect(current()).toHaveLength(0)
  row('LICENSE').focus()
  await show('docs/api/参数 #1?.md')
  expect(current()).toEqual([row('docs/api/参数 #1?.md')])
  expect(row('examples/').getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(row('LICENSE'))
  expect(select).not.toHaveBeenCalled()
})

it('scopes a prefix, merges duplicate records and distinguishes a file from a same-name folder', async () => {
  const paths = ['note.md', 'docs/a', 'docs/a', 'docs/a/file.txt', 'docs/']
  await show(
    'docs/a',
    paths.map((path) => ({ path })),
    'docs/',
  )
  expect(visible().map((button) => button.title)).toEqual([
    'docs/a',
    'docs/a/',
    'docs/a/file.txt',
  ])
  expect(row('docs/a').textContent).toBe('a')
  expect(current()).toEqual([row('docs/a')])
  await show('', [])
  expect(visible()).toHaveLength(0)
})

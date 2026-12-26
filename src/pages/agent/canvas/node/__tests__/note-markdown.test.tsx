import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import NoteMarkdown from '../note-markdown'

const view = createReactHarness()
beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

const find = <E extends Element = HTMLElement>(selector: string) =>
  document.querySelector<E>(selector)

it('draws Markdown, with a single new line as one', async () => {
  await view.render(
    <NoteMarkdown text={'# Plan\n- first **step**\n\none\ntwo'} />,
  )
  expect(find('h1')?.textContent).toBe('Plan')
  expect(find('li strong')?.textContent).toBe('step')
  expect(find('br')).not.toBeNull()
})

it('runs and fetches nothing from a canvas somebody else made', async () => {
  await view.render(
    <NoteMarkdown
      text={[
        '<img src=x onerror="alert(1)"><script>alert(2)</script>',
        '![a picture](https://tracker.example/pixel.png)',
        '[run](javascript:alert(3)) [local](file:///etc) [docs](https://example.com)',
      ].join('\n\n')}
    />,
  )
  expect(find('img, script, iframe, [onerror]')).toBeNull()
  expect(document.body.textContent).toContain('<script>')
  expect(document.body.textContent).toContain('a picture')
  const links = [...document.querySelectorAll('a')]
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    'https://example.com',
  ])
  expect(links[0].target).toBe('_blank')
  expect(links[0].rel).toBe('noopener noreferrer')
  // Clicking it must not drag the note.
  expect(links[0].classList.contains('nodrag')).toBe(true)
})

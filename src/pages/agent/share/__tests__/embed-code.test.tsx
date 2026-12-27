import { expect, it } from 'vitest'
import {
  buildAgentEmbedCode,
  buildAgentWidgetShareUrl,
  parseAgentShareAccess,
} from '../access'

const input = {
  agentId: 'fixture',
  betaToken: 'fixture+token',
  origin: 'https://example.test',
  userId: 'a & b',
  frameTitle: 'Chat <research> & "sources"',
  launcherTitle: 'Open "chat"',
}

it('writes the code of a block in the page and of the whole page', () => {
  const src =
    'https://example.test/agent/share?shared_id=fixture&amp;from=agent&amp;auth=fixture%2Btoken&amp;userId=a+%26+b'
  const code = (embedType: 'fullscreen' | 'page') =>
    buildAgentEmbedCode({ ...input, frameTitle: 'Chat', embedType })
  // Sites hold this code, so it stays as it is, letter by letter.
  expect(code('fullscreen')).toBe(`<iframe
  src="${src}"
  title="Chat"
  style="width:100%;height:100%;min-height:600px;min-height:min(600px,100dvh)"
  frameborder="0"
></iframe>`)
  expect(code('page')).toBe(`<iframe
  src="${src}"
  title="Chat"
  style="position:fixed;inset:0;width:100%;height:100%;border:none"
  frameborder="0"
></iframe>`)
})

it('says in the address of a widget that it starts open, and nothing otherwise', () => {
  const access = (startOpen: boolean) => {
    const url = new URL(
      buildAgentWidgetShareUrl({ ...input, widgetSettings: { startOpen } }),
    )
    return [
      url.searchParams.get('start_open'),
      parseAgentShareAccess(url.searchParams).widgetSettings.startOpen,
    ]
  }
  expect(access(true)).toEqual(['true', true])
  expect(access(false)).toEqual([null, false])
})

it.each(['widget', 'fullscreen', 'page'] as const)(
  'the generated %s iframe keeps the localized name and URL parameters separate',
  (embedType) => {
    const doc = new DOMParser().parseFromString(
      buildAgentEmbedCode({ ...input, embedType }),
      'text/html',
    )
    const frame = doc.querySelector('iframe')!
    expect(doc.querySelectorAll('iframe')).toHaveLength(1)
    expect(frame.title).toBe(
      embedType === 'widget' ? input.launcherTitle : input.frameTitle,
    )
    const url = new URL(frame.src)
    expect(url.origin).toBe(input.origin)
    expect(url.searchParams.get('auth')).toBe(input.betaToken)
    expect(url.searchParams.get('userId')).toBe(input.userId)
    if (embedType === 'widget') {
      expect(frame.dataset.windowTitle).toBe(input.frameTitle)
      expect(url.searchParams.get('mode')).toBe('master')
      expect(doc.querySelector('script')?.previousElementSibling).toBe(frame)
    } else {
      expect(doc.querySelector('script')).toBeNull()
    }
  },
)

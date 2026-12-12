import { expect, it } from 'vitest'
import { buildAgentEmbedCode } from '../access'

const input = {
  agentId: 'fixture',
  betaToken: 'fixture+token',
  origin: 'https://example.test',
  userId: 'a & b',
  frameTitle: 'Chat <research> & "sources"',
  launcherTitle: 'Open "chat"',
}

it.each(['widget', 'fullscreen'] as const)(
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

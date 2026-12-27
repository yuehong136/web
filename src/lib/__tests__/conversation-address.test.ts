import { describe, expect, it } from 'vitest'
import {
  conversationPath,
  pageOfAddress,
  readConversationAddress,
} from '../conversation-address'

const app = '0f3a5c6e7b8d49e1a2b3c4d5e6f70819'
const chat = 'b1c2d3e4f5061728394a5b6c7d8e9f00'

describe('the address of a conversation', () => {
  it('names the page, the app and the conversation', () => {
    expect(conversationPath('/home', app, chat)).toBe(`/home/${app}/${chat}`)
    expect(conversationPath('/explore', app)).toBe(`/explore/${app}`)
    // Without an app there is no conversation to read.
    expect(conversationPath('/home', '', chat)).toBe('/home')
  })

  it.each(['/home', '/explore'] as const)('is read back on %s', (page) => {
    expect(
      readConversationAddress(page, conversationPath(page, app, chat)),
    ).toEqual({ appId: app, conversationId: chat, isBroken: false })
    expect(readConversationAddress(page, conversationPath(page, app))).toEqual({
      appId: app,
      conversationId: null,
      isBroken: false,
    })
    expect(readConversationAddress(page, page)).toEqual({
      appId: null,
      conversationId: null,
      isBroken: false,
    })
  })

  it('keeps an id one part of the path', () => {
    const path = conversationPath('/home', 'a/../b', 'c?d#e')
    expect(path).toBe('/home/a%2F..%2Fb/c%3Fd%23e')
    expect(readConversationAddress('/home', path)).toMatchObject({
      appId: null,
      conversationId: null,
      isBroken: true,
    })
  })

  it.each([
    'a%2Fb',
    'What%20is%20this',
    '..%2F..%2Fsettings',
    '%3Cscript%3E',
    'x'.repeat(65),
  ])('takes %s for no id', (id) => {
    for (const path of [`/home/${id}`, `/home/${app}/${id}`])
      expect(readConversationAddress('/home', path)).toEqual({
        appId: null,
        conversationId: null,
        isBroken: true,
      })
  })
})

it('counts every conversation as its page', () => {
  expect(pageOfAddress('/home')).toBe('/home')
  expect(pageOfAddress(`/home/${app}/${chat}`)).toBe('/home')
  expect(pageOfAddress(`/explore/${app}`)).toBe('/explore')
  expect(pageOfAddress('/studio/create-app')).toBe('/studio/create-app')
})

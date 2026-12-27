import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiClient, APIError } from '@/api/client'
import { changeLanguage } from '@/locales/i18n'
import { GoogleTokenField } from '../components/google-token-field'
import { DataSourceKey } from '../types'
import {
  googleAuthorizationLink,
  parseGoogleCredentials,
} from '../constants/google'

const gmail = DataSourceKey.GMAIL
const drive = DataSourceKey.GOOGLE_DRIVE
const web = {
  client_id: 'test-id',
  client_secret: 'fixture-secret',
  auth_uri: 'https://accounts.google.com/o/oauth2/auth',
  token_uri: 'https://oauth2.googleapis.com/token',
}
const raw = JSON.stringify({ web })
const tokens = JSON.stringify({
  client_id: web.client_id,
  client_secret: web.client_secret,
  refresh_token: 'synthetic-refresh',
  token: 'synthetic-access',
  expiry: null,
})
const flow = {
  flow_id: 'bound-state',
  expires_in: 5,
  authorization_url:
    web.auth_uri +
    '?client_id=test-id&state=bound-state&response_type=code&code_challenge_method=S256&code_challenge=pkce',
}
const popup = () => ({
  closed: false,
  location: { replace: vi.fn() },
  close: vi.fn(),
  opener: {},
})
const changes = vi.fn()
function Harness({
  source,
  initial,
}: {
  source: typeof gmail | typeof drive
  initial: string
}) {
  const [value, set] = useState(initial)
  return (
    <GoogleTokenField
      source={source}
      value={value}
      onChange={(next) => {
        set(next)
        changes(next)
      }}
    />
  )
}

let root: Root
let host: HTMLDivElement
const render = (source: typeof gmail | typeof drive, initial = '') =>
  act(async () =>
    root.render(<Harness key={source} source={source} initial={initial} />),
  )
const button = (name: string) =>
  [...host.querySelectorAll('button')].find((el) => el.textContent === name)!
const click = (name: string) => act(async () => button(name).click())
const file = (text = raw, name = 'credentials.json') => ({
  name,
  size: text.length,
  text: async () => text,
})
const upload = (...files: ReturnType<typeof file>[]) =>
  act(async () => {
    const input = host.querySelector('input[type=file]')!
    Object.defineProperty(input, 'files', { configurable: true, value: files })
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
const poll = () =>
  act(async () => vi.advanceTimersByTimeAsync(1500).then(() => {}))

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await changeLanguage('en-US')
  changes.mockReset()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  vi.useFakeTimers()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it.each([gmail, drive] as const)(
  'accepts one JSON file and conceals saved credentials for %s',
  async (source) => {
    const post = vi.spyOn(apiClient, 'post')
    await render(source, tokens)
    expect(host.querySelector('input')).toBeNull()
    expect(host.innerHTML).not.toContain('fixture-secret')
    expect(changes).not.toHaveBeenCalled()
    await click('Replace credentials')
    const picker = host.querySelector<HTMLInputElement>('input[type=file]')!
    expect(picker.multiple).toBe(false)
    expect(picker.accept).toContain('.json')
    expect(picker.hasAttribute('webkitdirectory')).toBe(false)
    for (const invalid of [
      [file(tokens), file(tokens)],
      [file(tokens, 'upload.txt')],
      [{ ...file(tokens), webkitRelativePath: 'dir/a.json' }],
      [{ ...file(tokens), size: 70_000 }],
      [file('[]')],
      [file('fixture-secret')],
      [file('{"web":{}}')],
      [file('{"token":"synthetic"}')],
    ]) {
      await upload(...invalid)
      expect(host.querySelector('[role=alert]')).toBeTruthy()
      expect(host.innerHTML).not.toContain('fixture-secret')
      expect(changes).toHaveBeenLastCalledWith('')
    }
    await upload(file(tokens, 'token.JSON'))
    expect(changes).toHaveBeenLastCalledWith(tokens)
    expect(host.innerHTML).not.toContain('synthetic-refresh')
    expect(host.querySelector('[role=alert]')).toBeNull()
    expect(post).not.toHaveBeenCalled()
  },
)

it.each([
  [gmail, 'gmail', 'Authenticate with Gmail'],
  [drive, 'google-drive', 'Authenticate with Google'],
] as const)(
  'authorizes %s using only the matching web flow and keeps tokens out of the DOM',
  async (source, channel, action) => {
    const win = popup()
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    const post = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce(flow)
      .mockRejectedValueOnce(new APIError(200, '106', 'pending'))
      .mockResolvedValueOnce({ credentials: tokens })
    await render(source)
    await upload(file())
    expect(changes).toHaveBeenLastCalledWith('')
    await click(action)
    expect(win.opener).toBeNull()
    expect(win.location.replace).toHaveBeenCalledWith(flow.authorization_url)
    await poll()
    expect(host.textContent).toContain('Waiting for authorization')
    expect(changes).toHaveBeenLastCalledWith('')
    win.closed = true
    await poll()
    expect(changes).toHaveBeenLastCalledWith(tokens)
    expect(win.close).toHaveBeenCalledOnce()
    expect(host.innerHTML).not.toContain('fixture-secret')
    expect(post.mock.calls.map(([url, body]) => [url, body])).toEqual([
      [
        `/v1/connectors/google/oauth/web/start?source=${channel}`,
        { credentials: raw },
      ],
      ...Array(2).fill([
        `/v1/connectors/google/oauth/web/result?source=${channel}`,
        { flow_id: flow.flow_id },
      ]),
    ])
  },
)

it('offers safe retries for blocked popups, timeout, denied and another client’s tokens', async () => {
  const win = popup()
  vi.spyOn(window, 'open')
    .mockReturnValueOnce(null)
    .mockReturnValue(win as unknown as Window)
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce({ ...flow, expires_in: 1 })
    .mockRejectedValueOnce(new Error('fixture-secret'))
    .mockResolvedValueOnce(flow)
    .mockResolvedValueOnce({
      credentials: tokens.replace('test-id', 'foreign'),
    })
    .mockResolvedValueOnce(flow)
    .mockResolvedValueOnce({ credentials: tokens })
  await render(gmail)
  await upload(file())
  const start = () => click('Authenticate with Gmail')
  await start()
  expect(host.textContent).toContain('Allow pop-ups')
  expect(post).not.toHaveBeenCalled()
  await start()
  await poll()
  expect(host.textContent).toContain('timed out')
  await start()
  expect(host.querySelector('[role=alert]')).toBeTruthy()
  expect(host.textContent).not.toContain('fixture-secret')
  await start()
  await poll()
  expect(changes).toHaveBeenLastCalledWith('')
  await start()
  await poll()
  expect(changes).toHaveBeenLastCalledWith(tokens)
})

it('ignores replaced file reads, abandoned popups and responses for a previous account', async () => {
  const text = Promise.withResolvers<string>()
  const pending = Promise.withResolvers<{ credentials: string }>()
  const win = popup()
  vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
  const post = vi
    .spyOn(apiClient, 'post')
    .mockResolvedValueOnce(flow)
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(flow)
  const owner = vi.fn(() => true)
  vi.spyOn(apiClient, 'captureOwner').mockReturnValue(owner)
  await render(gmail)
  await upload({ ...file(), text: () => text.promise })
  await upload(file())
  await act(async () => text.resolve(tokens))
  await click('Authenticate with Gmail')
  await poll()
  await click('Cancel')
  expect(win.close).toHaveBeenCalledOnce()
  await act(async () => pending.resolve({ credentials: tokens }))
  expect(changes).toHaveBeenLastCalledWith('')
  await click('Authenticate with Gmail')
  owner.mockReturnValue(false)
  await poll()
  expect(changes).toHaveBeenLastCalledWith('')
  expect(post).toHaveBeenCalledTimes(3)
  expect(host.textContent).not.toContain('Authenticate with Gmail')
  await render(drive)
  expect(host.innerHTML).not.toContain('fixture-secret')
})

it('discards an upload or pending client when the owner changes before authorization', async () => {
  const post = vi.spyOn(apiClient, 'post')
  const open = vi.spyOn(window, 'open')
  const owner = vi.fn(() => true)
  vi.spyOn(apiClient, 'captureOwner').mockReturnValue(owner)
  await render(gmail)
  const text = Promise.withResolvers<string>()
  await upload({ ...file(), text: () => text.promise })
  owner.mockReturnValue(false)
  await act(async () => text.resolve(raw))
  expect(button('Authenticate with Gmail')).toBeUndefined()
  expect(host.querySelector('output')).toBeNull()
  owner.mockReturnValue(true)
  await upload(file())
  owner.mockReturnValue(false)
  await click('Authenticate with Gmail')
  expect(button('Authenticate with Gmail')).toBeUndefined()
  expect(changes).toHaveBeenLastCalledWith('')
  expect(open).not.toHaveBeenCalled()
  expect(post).not.toHaveBeenCalled()
})

it('validates the Google flow destination and never treats untrusted configuration as an authorized token', () => {
  for (const url of [
    flow.authorization_url.replace(
      'accounts.google.com',
      'accounts.google.com.example.org',
    ),
    flow.authorization_url.replace('bound-state', 'incorrect'),
    flow.authorization_url.replace('test-id', 'other'),
    flow.authorization_url.replace('S256', 'plain'),
    flow.authorization_url + '&state=bound-state',
    flow.authorization_url + '&client_secret=secret',
  ])
    expect(() =>
      googleAuthorizationLink(
        { ...flow, authorization_url: url },
        web.client_id,
      ),
    ).toThrow()
  expect(
    parseGoogleCredentials(
      JSON.stringify({ web: { ...web, token_uri: 'https://other.invalid' } }),
    ),
  ).toBeUndefined()
  expect(
    parseGoogleCredentials(JSON.stringify({ installed: web })),
  ).toBeUndefined()
})

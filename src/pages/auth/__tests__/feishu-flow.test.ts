// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FeishuOutcome, FeishuResult } from '@/api/web-login'
import { feishuView } from '../feishu/feishu-view'
import { finishFlowOnce, readCallbackParams } from '../feishu/finish-flow'
import {
  flowStateOf,
  forgetFeishuAccount,
  readRememberedFeishuAccount,
  rememberFeishuAccount,
  saveFlow,
  takeFlow,
} from '../feishu/flow-storage'
import { startFeishuFlow } from '../feishu/start-feishu'
import { initialLoginStep, nextLoginStep } from '../login-steps'

const api = vi.hoisted(() => ({
  startFeishu: vi.fn(),
  startFeishuLink: vi.fn(),
  completeFeishu: vi.fn(),
  completeFeishuLink: vi.fn(),
}))
vi.mock('@/api/web-login', () => ({ webLoginAPI: api }))

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  Object.values(api).forEach((mock) => mock.mockReset())
})

const login = (result: FeishuResult, passwordEnabled = true) =>
  feishuView(result, 'login', { passwordEnabled })

describe('feishuView', () => {
  it('maps every first-sign-in answer to its moment and next steps', () => {
    expect(login({ outcome: 'signed_in' })).toEqual({
      moment: 'signed-in',
      actions: [],
    })
    expect(login({ outcome: 'signed_in', account_created: true })).toEqual({
      moment: 'welcome-new',
      actions: ['ask-question', 'upload-document'],
    })
    expect(
      login({ outcome: 'account_not_found', ticket: 't', registration: 'open' }),
    ).toEqual({
      moment: 'first-visit',
      actions: ['create-account', 'link-account'],
    })
    expect(
      login({ outcome: 'account_not_found', ticket: 't', registration: 'approval' }),
    ).toEqual({
      moment: 'first-visit',
      actions: ['request-access', 'link-account'],
    })
    // Closed registration answers an unknown account with its mode.
    expect(
      login({ outcome: 'account_not_found', ticket: 't', registration: 'closed' }),
    ).toEqual({ moment: 'closed', actions: ['link-account', 'copy-request'] })
    expect(login({ outcome: 'pending_approval', ticket: 't' })).toEqual({
      moment: 'pending',
      actions: ['link-account'],
    })
    // After register the ticket is spent: nothing to link with.
    expect(login({ outcome: 'pending_approval' })).toEqual({
      moment: 'pending',
      actions: ['use-email'],
    })
    expect(login({ outcome: 'registration_rejected', ticket: 't' })).toEqual({
      moment: 'rejected',
      actions: ['link-account', 'copy-request'],
    })
    expect(login({ outcome: 'linked' })).toEqual({
      moment: 'linked',
      actions: ['continue'],
    })
  })

  it('offers recovery steps and never the email path when passwords are off', () => {
    expect(login({ outcome: 'access_denied' })).toEqual({
      moment: 'denied',
      actions: ['retry-feishu', 'use-email'],
    })
    expect(login({ outcome: 'access_denied' }, false).actions).toEqual([
      'retry-feishu',
      'back-to-sign-in',
    ])
    expect(login({ outcome: 'expired' })).toEqual({
      moment: 'expired',
      actions: ['retry-feishu'],
    })
    expect(login({ outcome: 'not_in_app_scope' }).actions).toEqual([
      'copy-request',
      'use-email',
    ])
    expect(login({ outcome: 'tenant_not_allowed' }).moment).toBe(
      'tenant-not-allowed',
    )
    for (const outcome of [
      'account_disabled',
      'disabled',
      'misconfigured',
    ] as FeishuOutcome[])
      expect(login({ outcome }, false).actions).toEqual(['back-to-sign-in'])
  })

  it('answers for the organisation when its enterprise connection decides', () => {
    // Link-only: prove an existing account with its password, or ask an admin.
    expect(login({ outcome: 'link_required', ticket: 't', registration: 'closed' })).toEqual({
      moment: 'link-required',
      actions: ['link-account', 'copy-request'],
    })
    expect(login({ outcome: 'link_required', ticket: 't' }, false)).toEqual({
      moment: 'link-required',
      actions: ['copy-request', 'back-to-sign-in'],
    })
    expect(login({ outcome: 'not_provisioned' })).toEqual({
      moment: 'not-provisioned',
      actions: ['copy-request', 'use-email'],
    })
    expect(login({ outcome: 'not_a_member' })).toEqual({
      moment: 'not-a-member',
      actions: ['copy-request', 'use-email'],
    })
    for (const [outcome, moment] of [
      ['directory_inactive', 'directory-inactive'],
      ['identity_conflict', 'identity-conflict'],
      ['enterprise_unavailable', 'enterprise-unavailable'],
    ] as const)
      expect(login({ outcome })).toEqual({ moment, actions: ['use-email'] })
    // From the settings page every answer still leads back there.
    expect(
      feishuView({ outcome: 'not_a_member' }, 'link', { passwordEnabled: true }),
    ).toEqual({ moment: 'not-a-member', actions: ['back-to-settings'] })
  })

  it('leads every answer of a settings link back to the settings page', () => {
    const link = (outcome: FeishuOutcome) =>
      feishuView({ outcome }, 'link', { passwordEnabled: true })
    expect(link('identity_in_use')).toEqual({
      moment: 'identity-in-use',
      actions: ['back-to-settings'],
    })
    expect(link('already_linked').actions).toEqual(['back-to-settings'])
    expect(link('access_denied').actions).toEqual([
      'retry-feishu',
      'back-to-settings',
    ])
  })
})

describe('flow storage', () => {
  it('keeps a flow for its tab until it is finished once or expires', () => {
    const record = { flowSecret: 's', intent: 'login', returnTo: '/home' } as const
    expect(saveFlow('st1', record, 600, 1_000)).toBe(true)
    expect(takeFlow('st1', 2_000)).toEqual(record)
    expect(takeFlow('st1', 2_000)).toBeNull()

    saveFlow('st2', record, 600, 1_000)
    expect(takeFlow('st2', 1_000 + 600_000)).toBeNull()
  })

  it('drops expired and malformed records when a new flow starts', () => {
    sessionStorage.setItem('feishu-login:flow:junk', '{not json')
    saveFlow('old', { flowSecret: 's', intent: 'link', returnTo: '/' }, 1, 0)
    saveFlow('new', { flowSecret: 's', intent: 'link', returnTo: '/' }, 600, 5_000)
    expect(sessionStorage.getItem('feishu-login:flow:junk')).toBeNull()
    expect(sessionStorage.getItem('feishu-login:flow:old')).toBeNull()
    expect(sessionStorage.getItem('feishu-login:flow:new')).not.toBeNull()
  })

  it('reads the state from the authorize URL', () => {
    expect(
      flowStateOf('https://accounts.feishu.cn/open-apis/authen/v1/authorize?state=abc&x=1'),
    ).toBe('abc')
    expect(flowStateOf('not a url')).toBeNull()
  })

  it('remembers the last Feishu account for display only', () => {
    expect(readRememberedFeishuAccount()).toBeNull()
    rememberFeishuAccount({ name: 'Ada', avatarUrl: null })
    expect(readRememberedFeishuAccount()).toEqual({ name: 'Ada', avatarUrl: null })
    forgetFeishuAccount()
    expect(readRememberedFeishuAccount()).toBeNull()
    localStorage.setItem('feishu-login:last-account', '{"name":""}')
    expect(readRememberedFeishuAccount()).toBeNull()
  })
})

describe('startFeishuFlow', () => {
  it('records the flow under its state before leaving for Feishu', async () => {
    api.startFeishu.mockResolvedValue({
      kind: 'flow',
      flow: {
        authorize_url: 'https://accounts.feishu.cn/authorize?state=st',
        flow_secret: 'secret',
        expires_in: 600,
      },
    })
    const navigate = vi.fn()
    expect(await startFeishuFlow('login', '/memory', navigate)).toEqual({
      started: true,
    })
    expect(navigate).toHaveBeenCalledWith(
      'https://accounts.feishu.cn/authorize?state=st',
    )
    expect(takeFlow('st')).toEqual({
      flowSecret: 'secret',
      intent: 'login',
      returnTo: '/memory',
    })
  })

  it('reports a blocked start and uses the settings route for a link', async () => {
    api.startFeishuLink.mockResolvedValue({ kind: 'blocked', outcome: 'disabled' })
    const navigate = vi.fn()
    expect(await startFeishuFlow('link', '/settings', navigate)).toEqual({
      started: false,
      outcome: 'disabled',
    })
    expect(api.startFeishu).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('finishFlowOnce', () => {
  it('completes a login flow once with the stored secret and the code', async () => {
    saveFlow('fin1', { flowSecret: 'fs', intent: 'login', returnTo: '/memory' }, 600)
    api.completeFeishu.mockResolvedValue({
      result: { outcome: 'signed_in' },
      session: 'jwt',
    })
    const params = readCallbackParams('?state=fin1&code=c0de')
    const [first, second] = await Promise.all([
      finishFlowOnce(params),
      finishFlowOnce(params),
    ])
    expect(first).toBe(second)
    expect(api.completeFeishu).toHaveBeenCalledTimes(1)
    expect(api.completeFeishu).toHaveBeenCalledWith({
      state: 'fin1',
      flow_secret: 'fs',
      code: 'c0de',
    })
    expect(first).toEqual({
      intent: 'login',
      returnTo: '/memory',
      result: { outcome: 'signed_in' },
      session: 'jwt',
    })
  })

  it('passes a cancellation through and finishes a link on the settings route', async () => {
    saveFlow('fin2', { flowSecret: 'fs', intent: 'link', returnTo: '/settings' }, 600)
    api.completeFeishuLink.mockResolvedValue({ outcome: 'access_denied' })
    const flow = await finishFlowOnce(
      readCallbackParams('?state=fin2&error=access_denied'),
    )
    expect(api.completeFeishuLink).toHaveBeenCalledWith({
      state: 'fin2',
      flow_secret: 'fs',
      error: 'access_denied',
    })
    expect(flow.intent).toBe('link')
    expect(flow.result.outcome).toBe('access_denied')
  })

  it('answers expired without a record and unavailable when the request fails', async () => {
    const missing = await finishFlowOnce(readCallbackParams('?state=nobody&code=c'))
    expect(missing.result.outcome).toBe('expired')
    expect(api.completeFeishu).not.toHaveBeenCalled()

    saveFlow('fin3', { flowSecret: 'fs', intent: 'login', returnTo: '/' }, 600)
    api.completeFeishu.mockRejectedValue(new Error('offline'))
    const failed = await finishFlowOnce(readCallbackParams('?state=fin3&code=c'))
    expect(failed.result.outcome).toBe('unavailable')
  })
})

describe('login steps', () => {
  it('moves email → choice → password and back to the email', () => {
    const typed = nextLoginStep(initialLoginStep, {
      type: 'submit-email',
      email: ' ada@example.com ',
      feishuEnabled: true,
    })
    expect(typed).toEqual({ kind: 'choose', email: 'ada@example.com' })
    const password = nextLoginStep(typed, { type: 'use-password' })
    expect(password).toEqual({ kind: 'password', email: 'ada@example.com' })
    expect(nextLoginStep(password, { type: 'change-email' })).toEqual({
      kind: 'email',
      email: 'ada@example.com',
    })
    expect(
      nextLoginStep(initialLoginStep, {
        type: 'submit-email',
        email: 'ada@example.com',
        feishuEnabled: false,
      }),
    ).toEqual({ kind: 'password', email: 'ada@example.com' })
    expect(
      nextLoginStep(initialLoginStep, {
        type: 'submit-email',
        email: 'nope',
        feishuEnabled: false,
      }),
    ).toBe(initialLoginStep)
  })
})

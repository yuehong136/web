import { describe, expect, it } from 'vitest'
import type { AdminFeishuLogin } from '@/api/admin'
import {
  changesOf,
  draftFrom,
  normalizeTenantKeys,
  problemOf,
  suggestedRedirectUri,
} from '../feishu-draft'

const saved = (patch: Partial<AdminFeishuLogin> = {}): AdminFeishuLogin => ({
  enabled: true,
  app_id: 'cli_fixture',
  app_secret_set: true,
  app_secret_unreadable: false,
  domain: 'feishu',
  redirect_uri: 'https://cairvo.example/auth/feishu/callback',
  registration: 'approval',
  allowed_tenant_keys: [],
  token_endpoint_version: 'v2',
  locked: [],
  ready: true,
  secret_storage_available: true,
  ...patch,
})

describe('Feishu sign-in draft', () => {
  it('sends nothing for an untouched draft', () => {
    const current = saved()
    expect(changesOf(current, draftFrom(current))).toEqual({})
    expect(problemOf(current, draftFrom(current))).toBeNull()
  })

  it('sends only changed fields, trimmed, and leaves the secret alone unless asked', () => {
    const current = saved()
    const draft = {
      ...draftFrom(current),
      registration: 'open' as const,
      redirectUri: ' https://cairvo.example/auth/feishu/callback ',
      allowedTenantKeys: [' tk_a ', 'tk_a', '', 'tk_b'],
    }
    expect(changesOf(current, draft)).toEqual({
      registration: 'open',
      allowed_tenant_keys: ['tk_a', 'tk_b'],
    })
    expect(changesOf(current, { ...draft, newSecret: ' s3cret ' })).toMatchObject({
      app_secret: 's3cret',
    })
    expect(changesOf(current, { ...draft, clearSecret: true })).toMatchObject({
      clear_app_secret: true,
    })
    // A secret that was never set has nothing to clear.
    const unset = saved({ app_secret_set: false, enabled: false })
    expect(
      changesOf(unset, { ...draftFrom(unset), clearSecret: true }),
    ).toEqual({})
  })

  it('never sends a field the deployment config sets', () => {
    const current = saved({ locked: ['enabled', 'app_secret', 'registration'] })
    expect(
      changesOf(current, {
        ...draftFrom(current),
        enabled: false,
        registration: 'closed',
        newSecret: 'ignored',
        domain: 'lark',
      }),
    ).toEqual({ domain: 'lark' })
  })

  it('mirrors what the admin service refuses', () => {
    const current = saved()
    const draft = draftFrom(current)
    expect(problemOf(current, { ...draft, redirectUri: 'ftp://x' })).toBe(
      'redirect-uri',
    )
    expect(problemOf(current, { ...draft, clearSecret: true })).toBe(
      'needs-credentials',
    )
    expect(problemOf(current, { ...draft, appId: '' })).toBe('needs-credentials')
    expect(
      problemOf(saved({ app_secret_unreadable: true }), draft),
    ).toBe('needs-credentials')
    // Switched off, an incomplete setup is fine to save.
    expect(
      problemOf(current, { ...draft, enabled: false, clearSecret: true }),
    ).toBeNull()
    // A new App ID needs the new app's secret; clearing is not enough.
    expect(problemOf(current, { ...draft, enabled: false, appId: 'cli_other' })).toBe(
      'app-id-needs-secret',
    )
    expect(
      problemOf(current, {
        ...draft,
        enabled: false,
        appId: 'cli_other',
        clearSecret: true,
      }),
    ).toBe('app-id-needs-secret')
    expect(
      problemOf(current, { ...draft, appId: 'cli_other', newSecret: 'next' }),
    ).toBeNull()
    // Unless the deployment config owns the secret.
    const lockedSecret = saved({ locked: ['app_secret'] })
    expect(
      problemOf(lockedSecret, { ...draftFrom(lockedSecret), appId: 'cli_other' }),
    ).toBeNull()
  })

  it('normalizes tenant keys and suggests the callback on this origin', () => {
    expect(normalizeTenantKeys([' a', 'b ', 'a', ' '])).toEqual(['a', 'b'])
    expect(
      suggestedRedirectUri('https://cairvo.example/', '/auth/feishu/callback'),
    ).toBe('https://cairvo.example/auth/feishu/callback')
  })
})

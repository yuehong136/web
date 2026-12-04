import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import type { GatewayCatalogModel } from '@/api/model-gateway'
import {
  ccSwitchLink,
  claudeCodeModelName,
  claudeCodeSettings,
  clientLogo,
  clientModels,
  codexConfig,
  gatewayRoot,
  installPowershell,
  installShell,
  installUrl,
} from '../client-setup'

const model = (
  name: string,
  extra: Partial<GatewayCatalogModel> = {},
): GatewayCatalogModel =>
  ({
    call_name: name,
    model_name: name,
    provider: 'Tongyi-Qianwen',
    state: 'callable',
    servable_types: ['chat'],
    endpoints: ['chat.completions', 'messages', 'responses'],
    ...extra,
  }) as GatewayCatalogModel

const decoded = (value: string | null) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(value ?? ''), (char) => char.charCodeAt(0)),
  )

const setup = {
  root: 'https://gateway.example.com',
  apiKey: 'sk-mrag-test',
  model: 'qwen-max',
  fastModel: 'qwen-flash',
}

it('takes the /v1 off the data plane address, with or without a trailing slash', () => {
  expect(gatewayRoot('http://127.0.0.1:9390/v1')).toBe('http://127.0.0.1:9390')
  expect(gatewayRoot('https://gateway.example.com/v1/')).toBe(
    'https://gateway.example.com',
  )
  expect(gatewayRoot('https://gateway.example.com/llm')).toBe(
    'https://gateway.example.com/llm',
  )
})

describe('the models a client is offered', () => {
  const models = [
    model('qwen-max'),
    model('deepseek-chat', { endpoints: ['chat.completions', 'messages'] }),
    model('claude-sonnet', { endpoints: ['messages'], protocol: 'anthropic' }),
    model('closed', { state: 'closed' }),
    model('bge-m3', {
      servable_types: ['embedding'],
      endpoints: ['embeddings'],
    }),
  ]

  it('gives Claude Code every callable chat model', () => {
    expect(
      clientModels('claude-code', models).map((item) => item.call_name),
    ).toEqual(['qwen-max', 'deepseek-chat', 'claude-sonnet'])
  })

  it('gives Codex only the ones that serve the Responses API', () => {
    expect(clientModels('codex', models).map((item) => item.call_name)).toEqual(
      ['qwen-max'],
    )
  })

  it('offers every chat model where the server does not list endpoints', () => {
    const legacy = [model('qwen-max', { endpoints: undefined })]
    expect(clientModels('codex', legacy)).toHaveLength(1)
  })
})

describe('Claude Code', () => {
  it('names every model alias, so no call leaves under a Claude name', () => {
    expect(JSON.parse(claudeCodeSettings(setup))).toEqual({
      env: {
        ANTHROPIC_BASE_URL: 'https://gateway.example.com/claude-code',
        ANTHROPIC_AUTH_TOKEN: 'sk-mrag-test',
        ANTHROPIC_MODEL: 'qwen-max',
        ANTHROPIC_DEFAULT_OPUS_MODEL: 'qwen-max',
        ANTHROPIC_DEFAULT_SONNET_MODEL: 'qwen-max',
        ANTHROPIC_DEFAULT_HAIKU_MODEL: 'qwen-flash',
        CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: '1',
      },
    })
  })

  it('uses the main model for background work when none is chosen', () => {
    const { env } = JSON.parse(claudeCodeSettings({ ...setup, fastModel: '' }))
    expect(env.ANTHROPIC_DEFAULT_HAIKU_MODEL).toBe('qwen-max')
  })

  it('leaves the models out when the model routes are to decide', () => {
    const { env } = JSON.parse(
      claudeCodeSettings({ ...setup, model: '', fastModel: 'qwen-flash' }),
    )
    expect(Object.keys(env)).toEqual([
      'ANTHROPIC_BASE_URL',
      'ANTHROPIC_AUTH_TOKEN',
      'CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY',
    ])
  })

  it('marks a model that takes a million tokens the way Claude Code reads it', () => {
    expect(
      claudeCodeModelName(model('qwen-long', { max_input_tokens: 1_000_000 })),
    ).toBe('qwen-long[1m]')
    expect(
      claudeCodeModelName(model('qwen-max', { max_input_tokens: 262_144 })),
    ).toBe('qwen-max')
    expect(claudeCodeModelName(model('unknown'))).toBe('unknown')
  })
})

describe('Codex', () => {
  it('writes a Responses provider that reads its key from the environment', () => {
    expect(
      codexConfig({ root: setup.root, name: 'Cairvo', model: 'qwen-max' }),
    ).toBe(
      [
        'model = "qwen-max"',
        'model_provider = "gateway"',
        '',
        '[model_providers.gateway]',
        'name = "Cairvo"',
        'base_url = "https://gateway.example.com/codex/v1"',
        'wire_api = "responses"',
        'env_key = "GATEWAY_API_KEY"',
        'model_catalog_url = "https://gateway.example.com/codex/v1/models"',
      ].join('\n'),
    )
  })

  it('leaves the model line out when there is none to name', () => {
    expect(
      codexConfig({ root: setup.root, name: 'Cairvo', model: '' }).split(
        '\n',
      )[0],
    ).toBe('model_provider = "gateway"')
  })
})

describe('the one-command setup', () => {
  const install = { client: 'claude-code' as const, name: 'Cairvo', ...setup }

  it('asks the gateway for the script of the client and shell, with the models and never the key', () => {
    expect(installUrl(install, 'sh')).toBe(
      'https://gateway.example.com/claude-code/install.sh?model=qwen-max&fast_model=qwen-flash',
    )
    expect(installUrl({ ...install, client: 'codex' }, 'ps1')).toBe(
      'https://gateway.example.com/codex/install.ps1?model=qwen-max&name=Cairvo',
    )
    // With no model named the script leaves the choice where it is, and the address is the bare script.
    expect(installUrl({ ...install, model: '' }, 'sh')).toBe(
      'https://gateway.example.com/claude-code/install.sh',
    )
    expect(installUrl(install, 'sh')).not.toContain('sk-mrag')
  })

  it('writes a model with a long-context mark so the address survives a shell', () => {
    const url = installUrl({ ...install, model: 'qwen-long[1m]' }, 'sh')
    expect(url).toContain('model=qwen-long%5B1m%5D')
    expect(new URL(url).searchParams.get('model')).toBe('qwen-long[1m]')
  })

  it('leaves out a display name the gateway would not write into a script', () => {
    const codex = { ...install, client: 'codex' as const }
    expect(installUrl({ ...codex, name: '模型网关' }, 'sh')).not.toContain(
      'name=',
    )
    expect(installUrl({ ...codex, name: "Mine'; id" }, 'sh')).not.toContain(
      'name=',
    )
    expect(installUrl({ ...codex, name: 'Acme AI 2' }, 'sh')).toContain(
      'name=Acme+AI+2',
    )
  })

  it('is one line for each shell, the key in the environment of the script', () => {
    expect(installShell(install)).toBe(
      "curl -fsSL 'https://gateway.example.com/claude-code/install.sh?model=qwen-max&fast_model=qwen-flash' | GATEWAY_API_KEY='sk-mrag-test' sh",
    )
    expect(installPowershell({ ...install, client: 'codex' })).toBe(
      "$env:GATEWAY_API_KEY = 'sk-mrag-test'; irm 'https://gateway.example.com/codex/install.ps1?model=qwen-max&name=Cairvo' | iex",
    )
  })

  it('quotes for the shell it is pasted into', () => {
    const quoted = { ...install, apiKey: "sk-it's" }
    expect(installShell(quoted)).toContain(`GATEWAY_API_KEY='sk-it'\\''s' sh`)
    expect(installPowershell(quoted)).toContain(
      `$env:GATEWAY_API_KEY = 'sk-it''s';`,
    )
  })
})

describe('the CC Switch import link', () => {
  const parse = (link: string) => {
    expect(link.startsWith('ccswitch://v1/import?')).toBe(true)
    return new URLSearchParams(link.slice(link.indexOf('?') + 1))
  }

  it('adds the gateway as a Claude Code provider with its models and discovery', () => {
    const params = parse(
      ccSwitchLink({ client: 'claude-code', name: 'Cairvo 网关', ...setup }),
    )
    expect(Object.fromEntries(params)).toMatchObject({
      resource: 'provider',
      app: 'claude',
      name: 'Cairvo 网关',
      endpoint: 'https://gateway.example.com/claude-code',
      apiKey: 'sk-mrag-test',
      apiFormat: 'anthropic',
      model: 'qwen-max',
      opusModel: 'qwen-max',
      sonnetModel: 'qwen-max',
      haikuModel: 'qwen-flash',
      configFormat: 'json',
    })
    expect(JSON.parse(decoded(params.get('config')))).toEqual({
      env: { CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: '1' },
    })
  })

  it('adds the gateway as a Codex provider with a catalog of its own origin', () => {
    const params = parse(
      ccSwitchLink({ client: 'codex', name: 'Cairvo', ...setup }),
    )
    expect(Object.fromEntries(params)).toMatchObject({
      app: 'codex',
      endpoint: 'https://gateway.example.com/codex/v1',
      apiKey: 'sk-mrag-test',
      apiFormat: 'openai_responses',
      model: 'qwen-max',
      configFormat: 'toml',
    })
    const config = decoded(params.get('config'))
    expect(config).toContain('wire_api = "responses"')
    expect(config).toContain(
      'model_catalog_url = "https://gateway.example.com/codex/v1/models"',
    )
    expect(params.has('haikuModel')).toBe(false)
  })

  it('carries a usage script that asks the key about itself, over HTTPS only', () => {
    const secure = parse(
      ccSwitchLink({ client: 'claude-code', name: 'Cairvo', ...setup }),
    )
    const script = decoded(secure.get('usageScript'))
    expect(script).toContain('"https://gateway.example.com/v1/usage"')
    expect(script).toContain('Bearer {{apiKey}}')
    expect(script).not.toContain('sk-mrag-test')
    expect(secure.get('usageEnabled')).toBe('true')
    // Run as CC Switch runs it: every quota of the key is a plan on the card.
    const { extractor } = runInNewContext(script) as {
      extractor: (response: unknown) => unknown
    }
    const month = { cost: 1.25 }
    expect(
      extractor({
        key: { name: 'laptop' },
        month,
        quotas: [
          {
            window: '5h',
            unit: 'tokens',
            limit: 2_000_000,
            used: 1_600_000,
            remaining: 400_000,
            resets_at: '2026-12-03T15:00:05Z',
          },
          {
            window: 'week',
            unit: 'usd',
            limit: 50,
            used: 12.5,
            remaining: 37.5,
            resets_at: null,
          },
        ],
      }),
    ).toEqual([
      {
        planName: 'laptop / 5h',
        remaining: 400_000,
        used: 1_600_000,
        total: 2_000_000,
        unit: 'tokens',
        extra: 'resets 2026-12-03T15:00:05Z',
      },
      {
        planName: 'laptop / week',
        remaining: 37.5,
        used: 12.5,
        total: 50,
        unit: 'USD',
        extra: '',
      },
    ])
    expect(extractor({ key: { name: 'laptop' }, month, quotas: [] })).toEqual({
      planName: 'laptop',
      used: 1.25,
      unit: 'USD',
    })

    // CC Switch refuses to run a script against plain HTTP.
    const local = parse(
      ccSwitchLink({
        client: 'claude-code',
        name: 'Cairvo',
        ...setup,
        root: 'http://127.0.0.1:9390',
      }),
    )
    expect(local.has('usageScript')).toBe(false)
    expect(local.has('usageEnabled')).toBe(false)
  })

  it('survives a round trip of characters a query string would mangle', () => {
    const link = ccSwitchLink({
      client: 'codex',
      name: 'A&B + 网关',
      ...setup,
    })
    const params = parse(link)
    expect(params.get('name')).toBe('A&B + 网关')
    expect(decoded(params.get('config'))).toContain('name = "A&B + 网关"')
  })
})

it('draws a mark only for the clients the gateway knows', () => {
  expect(clientLogo('Claude Code')).toBe('claudecode')
  expect(clientLogo('Codex')).toBe('codex')
  expect(clientLogo('curl')).toBeNull()
  expect(clientLogo('constructor')).toBeNull()
})

import { describe, expect, it } from 'vitest'
import type { GatewayCatalogModel } from '@/api/model-gateway'
import {
  ccSwitchLink,
  claudeCodeModelName,
  claudeCodePowershell,
  claudeCodeSettings,
  claudeCodeShell,
  clientLogo,
  clientModels,
  codexConfig,
  codexPowershell,
  codexShell,
  gatewayRoot,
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

  it('quotes values for each shell and ends with the command', () => {
    const quoted = { ...setup, apiKey: "sk-it's" }
    const posix = claudeCodeShell(quoted).split('\n')
    expect(posix).toContain(`export ANTHROPIC_AUTH_TOKEN='sk-it'\\''s'`)
    expect(posix.at(-1)).toBe('claude')
    const windows = claudeCodePowershell(quoted).split('\n')
    expect(windows).toContain(`$env:ANTHROPIC_AUTH_TOKEN = 'sk-it''s'`)
    expect(windows[0]).toBe(
      `$env:ANTHROPIC_BASE_URL = 'https://gateway.example.com/claude-code'`,
    )
    expect(windows.at(-1)).toBe('claude')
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

  it('keeps the key in the environment, never in the file', () => {
    expect(codexShell('sk-mrag-test')).toBe(
      "export GATEWAY_API_KEY='sk-mrag-test'\ncodex",
    )
    expect(codexPowershell('sk-mrag-test')).toBe(
      "$env:GATEWAY_API_KEY = 'sk-mrag-test'\ncodex",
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

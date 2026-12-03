import type { GatewayCatalogModel } from '@/api/model-gateway'
import { isCallable } from './catalog'

/**
 * What a coding agent is given to use the gateway. Each of the two has a base
 * URL of its own on the data plane, with the model list in the shape that
 * agent reads; the contract is in `MultiRAG:docs/model-gateway/README.md`.
 */
export const GATEWAY_CLIENTS = ['claude-code', 'codex'] as const
export type GatewayClient = (typeof GATEWAY_CLIENTS)[number]

/** The name each client is logged under: `client` of a request log. */
export const CLIENT_LOG_NAMES: Record<GatewayClient, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
}

/** Clients the gateway knows by name; any other one is logged as it names itself. */
export const KNOWN_LOG_CLIENTS = [
  'Claude Code',
  'Codex',
  'OpenCode',
  'OpenAI SDK',
  'Anthropic SDK',
]

const CLIENT_LOGOS: Record<string, string> = {
  'Claude Code': 'claudecode',
  Codex: 'codex',
  OpenCode: 'opencode',
  'OpenAI SDK': 'openai',
  'Anthropic SDK': 'anthropic',
}

/**
 * The `ProviderLogo` name of a client's mark. Only for the clients the
 * gateway knows: any other name is the caller's own text and gets no logo.
 */
export const clientLogo = (client: string): string | null =>
  Object.hasOwn(CLIENT_LOGOS, client) ? CLIENT_LOGOS[client] : null

/** The provider table and the variable of the Codex configuration written here. */
export const CODEX_PROVIDER_ID = 'gateway'
export const CODEX_KEY_VARIABLE = 'GATEWAY_API_KEY'

/** Claude Code's mark for a model that takes a million tokens of input. */
const LONG_CONTEXT = '[1m]'
const LONG_CONTEXT_TOKENS = 1_000_000

/** The data plane address without the `/v1` every OpenAI-style client adds itself. */
export const gatewayRoot = (baseUrl: string): string =>
  baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '')

export const claudeCodeBaseUrl = (root: string) => `${root}/claude-code`
export const codexBaseUrl = (root: string) => `${root}/codex/v1`

/** The chat models a client can talk to: Codex only speaks the Responses API. */
export function clientModels(
  client: GatewayClient,
  models: GatewayCatalogModel[],
): GatewayCatalogModel[] {
  const callable = models.filter(
    (model) => isCallable(model) && model.servable_types.includes('chat'),
  )
  if (client === 'claude-code') return callable
  // Older servers do not list endpoints; every chat model is offered then.
  return callable.filter(
    (model) => !model.endpoints || model.endpoints.includes('responses'),
  )
}

/** The name Claude Code is given for a model: with its mark for a long context. */
export const claudeCodeModelName = (
  model: Pick<GatewayCatalogModel, 'call_name' | 'max_input_tokens'>,
): string =>
  (model.max_input_tokens ?? 0) >= LONG_CONTEXT_TOKENS
    ? `${model.call_name}${LONG_CONTEXT}`
    : model.call_name

export interface ClaudeCodeSetup {
  root: string
  apiKey: string
  /** The model for the work itself; empty leaves the choice to the model routes. */
  model: string
  /** The model for background work such as titles; the main one when empty. */
  fastModel: string
}

/**
 * Claude Code's environment. Every one of its model aliases is named, so no
 * call goes out under a Claude name the gateway would have to map.
 */
export function claudeCodeEnv({
  root,
  apiKey,
  model,
  fastModel,
}: ClaudeCodeSetup): Record<string, string> {
  return {
    ANTHROPIC_BASE_URL: claudeCodeBaseUrl(root),
    ANTHROPIC_AUTH_TOKEN: apiKey,
    ...(model
      ? {
          ANTHROPIC_MODEL: model,
          ANTHROPIC_DEFAULT_OPUS_MODEL: model,
          ANTHROPIC_DEFAULT_SONNET_MODEL: model,
          ANTHROPIC_DEFAULT_HAIKU_MODEL: fastModel || model,
        }
      : {}),
    // Fills the /model picker from the gateway's own list.
    CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: '1',
  }
}

/** The `env` block of `~/.claude/settings.json`. */
export const claudeCodeSettings = (setup: ClaudeCodeSetup): string =>
  JSON.stringify({ env: claudeCodeEnv(setup) }, null, 2)

/** Single-quoted for a POSIX shell; a quote inside is closed, escaped, reopened. */
const shell = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`
/** Single-quoted for PowerShell, where a quote inside is doubled. */
const powershell = (value: string) => `'${value.replace(/'/g, "''")}'`

/** The display names the gateway writes into a script: anything else gets its default. */
const SCRIPT_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/

export interface InstallSetup {
  client: GatewayClient
  root: string
  apiKey: string
  /** Named in the script's address; empty leaves the client's own choice (or the model routes). */
  model: string
  /** Claude Code's model for background work. */
  fastModel?: string
  /** The provider's name as Codex shows it. */
  name?: string
}

/** The setup script the data plane serves for a client; the key is never part of its address. */
export function installUrl(
  { client, root, model, fastModel, name }: Omit<InstallSetup, 'apiKey'>,
  shell: 'sh' | 'ps1',
): string {
  const params = new URLSearchParams()
  if (model) params.set('model', model)
  if (client === 'claude-code' && model && fastModel)
    params.set('fast_model', fastModel)
  if (client === 'codex' && name && SCRIPT_NAME.test(name))
    params.set('name', name)
  const query = params.toString()
  return `${root}/${client}/install.${shell}${query ? `?${query}` : ''}`
}

/** One line for a POSIX shell: fetch the script and run it with the key in its environment. */
export const installShell = (setup: InstallSetup): string =>
  `curl -fsSL ${shell(installUrl(setup, 'sh'))} | GATEWAY_API_KEY=${shell(setup.apiKey)} sh`

/** The same for PowerShell, Windows' own or the newer one. */
export const installPowershell = (setup: InstallSetup): string =>
  `$env:GATEWAY_API_KEY = ${powershell(setup.apiKey)}; irm ${powershell(installUrl(setup, 'ps1'))} | iex`

export interface CodexSetup {
  root: string
  /** The name of the provider table, as Codex shows it. */
  name: string
  model: string
}

const toml = (value: string) => JSON.stringify(value)

/**
 * A provider for `~/.codex/config.toml`. The key stays out of the file: Codex
 * reads it from the variable named by `env_key`. The catalog tells Codex what
 * each model can do, so it does not fall back to guesses.
 */
export function codexConfig({ root, name, model }: CodexSetup): string {
  const base = codexBaseUrl(root)
  return [
    ...(model ? [`model = ${toml(model)}`] : []),
    `model_provider = ${toml(CODEX_PROVIDER_ID)}`,
    '',
    `[model_providers.${CODEX_PROVIDER_ID}]`,
    `name = ${toml(name)}`,
    `base_url = ${toml(base)}`,
    'wire_api = "responses"',
    `env_key = ${toml(CODEX_KEY_VARIABLE)}`,
    `model_catalog_url = ${toml(`${base}/models`)}`,
  ].join('\n')
}

/** Base64 of the UTF-8 text; `btoa` alone only takes Latin-1. */
function base64(text: string): string {
  let binary = ''
  for (const byte of new TextEncoder().encode(text))
    binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * What CC Switch shows on the provider's card: each quota of the key as a
 * plan of its own (its window, what is left of it and when it starts over),
 * or what the key spent this month when it has none. CC Switch only runs a
 * script against an HTTPS address of the provider's own origin, in a sandbox
 * that takes plain ES5.
 */
const usageScript = (root: string) =>
  `({
  request: {
    url: ${JSON.stringify(`${root}/v1/usage`)},
    method: "GET",
    headers: { "Authorization": "Bearer {{apiKey}}" }
  },
  extractor: function (response) {
    var quotas = response.quotas || [];
    var plans = [];
    for (var i = 0; i < quotas.length; i++) {
      plans.push({
        planName: response.key.name + " / " + quotas[i].window,
        remaining: quotas[i].remaining,
        used: quotas[i].used,
        total: quotas[i].limit,
        unit: quotas[i].unit === "usd" ? "USD" : "tokens",
        extra: quotas[i].resets_at ? "resets " + quotas[i].resets_at : ""
      });
    }
    if (plans.length) return plans;
    return { planName: response.key.name, used: response.month.cost, unit: "USD" };
  }
})`

export interface CcSwitchImport {
  client: GatewayClient
  /** The provider's name on its CC Switch card. */
  name: string
  root: string
  apiKey: string
  model: string
  fastModel: string
}

/**
 * A `ccswitch://` link that adds the gateway as a provider of one client, per
 * CC Switch's deep link protocol v1. It carries the key: build it when the
 * user clicks, never into the page.
 */
export function ccSwitchLink({
  client,
  name,
  root,
  apiKey,
  model,
  fastModel,
}: CcSwitchImport): string {
  const params = new URLSearchParams({ resource: 'provider' })
  if (client === 'claude-code') {
    params.set('app', 'claude')
    params.set('name', name)
    params.set('endpoint', claudeCodeBaseUrl(root))
    params.set('apiKey', apiKey)
    params.set('apiFormat', 'anthropic')
    if (model) {
      params.set('model', model)
      params.set('opusModel', model)
      params.set('sonnetModel', model)
      params.set('haikuModel', fastModel || model)
    }
    params.set(
      'config',
      base64(
        JSON.stringify({
          env: { CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY: '1' },
        }),
      ),
    )
    params.set('configFormat', 'json')
  } else {
    params.set('app', 'codex')
    params.set('name', name)
    params.set('endpoint', codexBaseUrl(root))
    params.set('apiKey', apiKey)
    params.set('apiFormat', 'openai_responses')
    if (model) params.set('model', model)
    // CC Switch takes the key from the link and drops `env_key`.
    params.set('config', base64(codexConfig({ root, name, model })))
    params.set('configFormat', 'toml')
  }
  if (root.startsWith('https://')) {
    params.set('usageScript', base64(usageScript(root)))
    params.set('usageEnabled', 'true')
  }
  return `ccswitch://v1/import?${params.toString()}`
}

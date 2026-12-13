import type { SandboxConfig, SandboxSchema, SandboxValue } from './types'

export type SshAuthMode = 'password' | 'private_key'

/** A partial config can echo stored credentials. Reject it before caching. */
export function publicSandboxConfig(
  value: SandboxConfig | undefined,
  provider?: string,
): SandboxConfig | null {
  if (
    !value ||
    typeof value.provider_type !== 'string' ||
    !value.provider_type ||
    (provider && provider !== value.provider_type) ||
    !value.config ||
    typeof value.config !== 'object' ||
    Array.isArray(value.config) ||
    !Array.isArray(value.configured_secrets) ||
    !Array.isArray(value.environment_overrides) ||
    ![...value.configured_secrets, ...value.environment_overrides].every(
      (key) => typeof key === 'string' && /^[\w.-]+$/.test(key),
    ) ||
    typeof value.active_provider_type !== 'string' ||
    typeof value.effective_provider_type !== 'string'
  )
    return null

  const {
    provider_type,
    config,
    configured_secrets,
    environment_overrides,
    active_provider_type,
    effective_provider_type,
  } = value
  if (
    Object.entries(config).some(
      ([field, stored]) =>
        !['string', 'number', 'boolean'].includes(typeof stored) ||
        (typeof stored === 'string' &&
          /(?:-----BEGIN [\w ]*PRIVATE KEY|:\/\/[^/\s]+@|[?&](?:sig|token|key|api_key|access_token|signature)=)/i.test(
            stored,
          )) ||
        configured_secrets.includes(field) ||
        /credential|password|passphrase|private[_-]?key|api[_-]?key|secret|token/i.test(
          field,
        ),
    )
  )
    return null

  return {
    provider_type,
    config,
    configured_secrets,
    environment_overrides,
    active_provider_type,
    effective_provider_type,
  }
}

/** Empty secret fields preserve stored values; explicit clears are separate actions. */
export function sandboxSubmitConfig(
  values: Record<string, SandboxValue>,
  schema: SandboxSchema,
  provider: string,
  authMode: SshAuthMode,
  clearedSecrets: string[],
): Record<string, SandboxValue> {
  const config = Object.fromEntries(
    Object.entries(values).filter(
      ([key, value]) =>
        schema[key] &&
        !schema[key].readonly &&
        schema[key].scope !== 'deployment' &&
        !(schema[key].secret && value === ''),
    ),
  )
  for (const key of clearedSecrets) config[key] = ''
  if (provider === 'ssh') {
    if (authMode === 'password') {
      config.private_key = ''
      config.passphrase = ''
    } else config.password = ''
  }
  return config
}

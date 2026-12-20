import {
  BeginId,
  JsonSchemaDataType,
  TypesWithArray,
  WebhookContentType,
  WebhookMethod,
  WebhookSecurityAuthType,
} from '../constant'
import type { TFunction } from 'i18next'
import type { AgentFlow, AgentWebhookTestRequest } from '@/types/agent'
import type { IBeginForm } from '../types'

interface SchemaField {
  key?: string
  type?: string
  required?: boolean
}

export interface WebhookTestBuildResult {
  request: AgentWebhookTestRequest
  warnings: string[]
}

export function getWebhookBeginConfig(flow?: AgentFlow): IBeginForm {
  const begin = flow?.dsl?.components?.[BeginId]?.obj?.params
  return (begin || {}) as IBeginForm
}

const sampleValueByType = (field: SchemaField) => {
  switch (field.type) {
    case JsonSchemaDataType.Number:
    case 'integer':
      return 1
    case JsonSchemaDataType.Object:
      return {}
    case TypesWithArray.ArrayObject:
      return [{}]
    case JsonSchemaDataType.Boolean:
      return true
    case 'file':
      return 'sample.txt'
    default:
      return `sample_${field.key || 'value'}`
  }
}

const buildObjectFromSchema = (fields: SchemaField[] = []) => {
  return fields.reduce<Record<string, unknown>>((result, field) => {
    if (!field.key) {
      return result
    }
    result[field.key] = sampleValueByType(field)
    return result
  }, {})
}

const stringifyRecord = (value: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, String(item ?? '')]),
  )

const encodeBasicAuth = (username?: string, password?: string) => {
  const raw = `${username || ''}:${password || ''}`
  if (typeof btoa === 'function') {
    return btoa(raw)
  }
  return raw
}

export function buildWebhookTestRequest(
  canvasId: string,
  config: IBeginForm,
  t: TFunction,
): WebhookTestBuildResult {
  const warnings: string[] = []
  const method = (config.methods?.[0] || WebhookMethod.Post).toUpperCase()
  const contentType = config.content_types || WebhookContentType.ApplicationJson
  const headers = stringifyRecord(buildObjectFromSchema(config.schema?.headers))
  const query = stringifyRecord(buildObjectFromSchema(config.schema?.query))
  const body = buildObjectFromSchema(config.schema?.body)
  const authType = config.security?.auth_type || WebhookSecurityAuthType.None

  if (authType === WebhookSecurityAuthType.Token) {
    const headerName = config.security?.token?.token_header || 'Authorization'
    const headerValue = config.security?.token?.token_value || ''
    if (headerValue) {
      headers[headerName] = headerValue
    }
  }

  if (authType === WebhookSecurityAuthType.Basic) {
    headers.Authorization = `Basic ${encodeBasicAuth(
      config.security?.basic_auth?.username,
      config.security?.basic_auth?.password,
    )}`
  }

  if (authType === WebhookSecurityAuthType.Jwt) {
    headers.Authorization = 'Bearer <paste-test-jwt>'
    warnings.push(t('agent.delivery.webhook.jwtWarning'))
  }

  return {
    request: {
      canvasId,
      method,
      query,
      headers,
      body,
      contentType,
    },
    warnings,
  }
}

/** The sample must never include either the private session or webhook credentials. */
export function webhookPreview(request: AgentWebhookTestRequest) {
  return {
    ...request,
    headers: {
      ...Object.fromEntries(
        Object.keys(request.headers || {}).map((key) => [
          key.toLowerCase() === 'authorization'
            ? 'X-Webhook-Authorization'
            : key,
          '<value>',
        ]),
      ),
      Authorization: 'Bearer <owner-token>',
    },
  }
}

export function buildWebhookCurlExample(
  webhookUrl: string,
  request: AgentWebhookTestRequest,
) {
  const params = new URLSearchParams(request.query)
  const url = `${webhookUrl}${params.toString() ? `?${params.toString()}` : ''}`
  const headers = Object.entries(request.headers || {})
    .map(([key, value]) => `  -H "${key}: ${value}"`)
    .join(' \\\n')

  const contentHeader =
    request.contentType &&
    request.contentType !== WebhookContentType.MultipartFormData
      ? `  -H "Content-Type: ${request.contentType}"`
      : ''
  const allHeaders = [contentHeader, headers].filter(Boolean).join(' \\\n')
  const hasBody = !['GET', 'HEAD'].includes(request.method.toUpperCase())
  const body = hasBody
    ? ` \\\n  -d '${JSON.stringify(request.body || {})}'`
    : ''

  return [`curl -X ${request.method} "${url}"`, allHeaders, body]
    .filter(Boolean)
    .join(' \\\n')
}

// Owner and credential checks can return HTTP 200 with an error envelope.
// A successful custom webhook body may also be arbitrary text or JSON.
export function webhookRejected(body: string) {
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    return false
  }
  if (!value || typeof value !== 'object') return false
  const result = value as Record<string, unknown>
  return (
    (typeof result.retcode === 'number' &&
      result.retcode !== 0 &&
      typeof result.retmsg === 'string') ||
    (typeof result.code === 'number' &&
      result.code !== 0 &&
      typeof result.message === 'string' &&
      (result.data == null || result.data === false))
  )
}

export function summarizeWebhookResponse(response: Response, bodyText: string) {
  return {
    status: response.status,
    statusText: response.statusText,
    ok: response.ok,
    body: bodyText,
  }
}

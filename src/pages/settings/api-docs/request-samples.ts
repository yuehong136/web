import type { OpenAPISpec } from '@/types/api'
import type { APIEndpoint, Schema } from '@/pages/settings/api-keys-types'
import { resolveSchema, seenThrough } from './api-schema'

/** Plain words for the fields that take any; a request with them runs as is. */
const WORDS: Record<string, string> = {
  question: 'What can you do?',
  query: 'What can you do?',
  content: 'Some text to keep.',
  name: 'Example',
  title: 'Example',
}

const FORMATS: Record<string, string> = {
  date: '2026-01-01',
  'date-time': '2026-01-01T00:00:00Z',
  email: 'name@example.com',
  uri: 'https://example.com',
  url: 'https://example.com',
  uuid: '00000000-0000-0000-0000-000000000000',
}

const FILE_NAME = 'document.pdf'

/** What only the reader knows, written like the key: `YOUR_DATASET_ID`. */
const placeholder = (name: string) =>
  `YOUR_${
    name
      .replace(/([a-z])([A-Z])/g, '$1_$2')
      .replace(/\W+/g, '_')
      .toUpperCase() || 'VALUE'
  }`

const isNull = (schema: Schema) => schema.type === 'null'

/**
 * A value the schema accepts: the example, default or first allowed value the
 * specification gives, otherwise one made up from the type and the name.
 */
export function exampleValue(
  spec: OpenAPISpec | null,
  input: Schema | undefined,
  name = '',
  seen: readonly string[] = [],
): unknown {
  const schema = resolveSchema(spec, input, seen)
  // An unknown reference, or one that contains itself.
  if (!input || !schema || schema.$ref) return {}
  const given = [
    schema.example,
    schema.examples?.[0],
    schema.const,
    schema.default,
    schema.enum?.find((value) => value !== null),
  ].find((value) => value !== undefined && value !== null && value !== '')
  if (given !== undefined) return given

  const next = seenThrough(input, seen)
  const member = (schema.anyOf ?? schema.oneOf)?.find((part) => !isNull(part))
  if (member) return exampleValue(spec, member, name, next)

  const type =
    [schema.type].flat().find((item) => item !== 'null') ??
    (schema.items ? 'array' : schema.properties ? 'object' : 'string')
  switch (type) {
    case 'array':
      // The one list every chat API shares.
      if (name === 'messages')
        return [{ role: 'user', content: WORDS.question }]
      return [exampleValue(spec, schema.items, name.replace(/s$/, ''), next)]
    case 'object':
      return exampleObject(spec, schema, next)
    case 'integer':
    case 'number':
      return schema.minimum ?? 1
    case 'boolean':
      return true
    default:
      return FORMATS[schema.format ?? ''] ?? WORDS[name] ?? placeholder(name)
  }
}

/**
 * The required fields. Where none is, the first one: an empty body updates
 * nothing, and in a request that deletes it can stand for "everything".
 */
function exampleObject(
  spec: OpenAPISpec | null,
  schema: Schema,
  seen: readonly string[],
) {
  const properties = Object.entries(schema.properties ?? {})
  const required = properties.filter(([key]) => schema.required?.includes(key))
  return Object.fromEntries(
    (required.length ? required : properties.slice(0, 1)).map(
      ([key, value]) => [key, exampleValue(spec, value, key, seen)],
    ),
  )
}

/** One request, ready to be written down in any language. */
export interface SampleRequest {
  method: APIEndpoint['method']
  url: string
  headers: Record<string, string>
  json?: unknown
  form?: { name: string; value: string; file: boolean }[]
}

const isFile = (schema: Schema | undefined) =>
  schema?.format === 'binary' || schema?.items?.format === 'binary'

/** The request of the samples. The key stays a placeholder; secrets never enter docs. */
export function sampleRequest(
  spec: OpenAPISpec | null,
  endpoint: APIEndpoint,
  url: string,
): SampleRequest {
  const parameters = endpoint.parameters ?? []
  const valueOf = (name: string) => {
    const parameter = parameters.find((item) => item.name === name)
    return String(
      parameter?.example ??
        exampleValue(spec, parameter?.schema ?? { type: 'string' }, name),
    )
  }
  const required = (place: string) =>
    parameters.filter((item) => item.required && item.in === place)
  const search = required('query')
    .map(({ name }) => `${name}=${encodeURIComponent(valueOf(name))}`)
    .join('&')
  const auth = endpoint.security?.[0]
  const credential = auth?.BetaBearer
    ? 'YOUR_BETA_TOKEN'
    : auth?.SessionBearer
      ? 'YOUR_SESSION_TOKEN'
      : 'YOUR_API_KEY'
  const request: SampleRequest = {
    method: endpoint.method,
    url:
      url.replace(/\{(\w+)\}/g, (_, name: string) => valueOf(name)) +
      (search && `?${search}`),
    headers: {
      Authorization: `Bearer ${credential}`,
      ...Object.fromEntries(
        required('header').map(({ name }) => [name, valueOf(name)]),
      ),
    },
  }

  const contents = endpoint.requestBody?.content ?? {}
  const multipart = contents['multipart/form-data']
  const json = contents['application/json'] ?? Object.values(contents)[0]
  if (json && json !== multipart) {
    request.headers['Content-Type'] = 'application/json'
    request.json =
      json.example ??
      Object.values(json.examples ?? {})[0]?.value ??
      exampleValue(spec, json.schema)
  } else if (multipart) {
    const schema = resolveSchema(spec, multipart.schema)
    request.form = Object.entries(schema?.properties ?? {})
      .filter(([name]) => schema?.required?.includes(name))
      .map(([name, value]) => {
        const field = resolveSchema(spec, value)
        const file = isFile(field)
        return {
          name,
          file,
          value: file ? FILE_NAME : String(exampleValue(spec, value, name)),
        }
      })
  }
  return request
}

const quote = (text: string) => `'${text.replace(/'/g, "'\\''")}'`

/** On one line where it fits, otherwise one entry per line. */
const layout = (
  [open, close]: string,
  entries: string[],
  indent: string,
  step: string,
) => {
  const line = `${open}${entries.join(', ')}${close}`
  if (indent.length + line.length <= 60 && !line.includes('\n')) return line
  const rows = entries.map((entry) => `${indent}${step}${entry},\n`).join('')
  return `${open}\n${rows}${indent}${close}`
}

/** A JSON value as a Python or JavaScript literal. */
function literal(
  value: unknown,
  words: Record<string, string>,
  step: string,
  indent: string,
): string {
  if (value === null || typeof value === 'boolean')
    return words[String(value)] ?? String(value)
  if (typeof value !== 'object') return JSON.stringify(value)
  const inner = indent + step
  const entries = Array.isArray(value)
    ? value.map((item) => literal(item, words, step, inner))
    : Object.entries(value).map(
        ([key, item]) =>
          `${JSON.stringify(key)}: ${literal(item, words, step, inner)}`,
      )
  return layout(Array.isArray(value) ? '[]' : '{}', entries, indent, step)
}

function curl({ method, url, headers, json, form }: SampleRequest) {
  const compact = JSON.stringify(json)
  return [
    method === 'GET' ? `curl ${quote(url)}` : `curl -X ${method} ${quote(url)}`,
    ...Object.entries(headers).map(
      ([name, value]) => `-H ${quote(`${name}: ${value}`)}`,
    ),
    ...(json === undefined
      ? []
      : [
          `-d ${quote(compact.length <= 60 ? compact : JSON.stringify(json, null, 2))}`,
        ]),
    ...(form ?? []).map(
      ({ name, value, file }) =>
        `-F ${quote(`${name}=${file ? '@' : ''}${value}`)}`,
    ),
  ].join(' \\\n  ')
}

const PYTHON = { true: 'True', false: 'False', null: 'None' }

function python({ method, url, headers, json, form }: SampleRequest) {
  // `json=` and `files=` bring their own content type.
  const sent = Object.fromEntries(
    Object.entries(headers).filter(([name]) => name !== 'Content-Type'),
  )
  const files = form?.filter(({ file }) => file) ?? []
  const fields = form?.filter(({ file }) => !file) ?? []
  const write = (value: unknown) => literal(value, PYTHON, '    ', '    ')
  const parts = [
    JSON.stringify(url),
    `headers=${write(sent)}`,
    json !== undefined && `json=${write(json)}`,
    fields.length > 0 &&
      `data=${write(Object.fromEntries(fields.map(({ name, value }) => [name, value])))}`,
    files.length > 0 &&
      `files=[${files
        .map(
          ({ name, value }) =>
            `(${JSON.stringify(name)}, open(${JSON.stringify(value)}, "rb"))`,
        )
        .join(', ')}]`,
  ].filter((part) => typeof part === 'string')
  return `# pip install requests
import requests

response = requests.${method.toLowerCase()}(
${parts.map((part) => `    ${part},\n`).join('')})
print(response.text)`
}

function node({ method, url, headers, json, form }: SampleRequest) {
  const write = (value: unknown) => literal(value, {}, '  ', '  ')
  const options = [
    method !== 'GET' && `method: ${JSON.stringify(method)}`,
    `headers: ${write(headers)}`,
    json !== undefined && `body: JSON.stringify(${write(json)})`,
    form && 'body: form',
  ].filter((part) => typeof part === 'string')
  const setup = form
    ? [
        form.some(({ file }) => file) &&
          'import { readFile } from "node:fs/promises";\n',
        'const form = new FormData();',
        ...form.map(({ name, value, file }) =>
          file
            ? `form.append(
  ${JSON.stringify(name)},
  new Blob([await readFile(${JSON.stringify(value)})]),
  ${JSON.stringify(value)},
);`
            : `form.append(${JSON.stringify(name)}, ${JSON.stringify(value)});`,
        ),
      ].filter((line) => typeof line === 'string')
    : []
  return `// request.mjs, Node.js 18 or later
${setup.map((line) => `${line}\n`).join('')}const response = await fetch(${JSON.stringify(url)}, {
${options.map((option) => `  ${option},\n`).join('')}});
console.log(await response.text());`
}

/** Names are the same in every interface language. */
export const SAMPLE_LANGUAGES = {
  curl: { label: 'cURL', highlight: 'bash', write: curl },
  python: { label: 'Python', highlight: 'python', write: python },
  node: { label: 'Node.js', highlight: 'javascript', write: node },
} as const
export type SampleLanguage = keyof typeof SAMPLE_LANGUAGES

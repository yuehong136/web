import type { OpenAPISpec } from '@/types/api'
import type { APIEndpoint, Schema } from '@/pages/settings/api-keys-types'

const refName = (ref: string) => ref.split('/').pop() || 'object'

/**
 * A schema with its reference and `allOf` parts folded in. What stands next to
 * a reference (a description, a default) belongs to the use, so it wins. A
 * reference that is unknown, or already in `seen`, stays as it is.
 */
export function resolveSchema(
  spec: OpenAPISpec | null,
  input: Schema | undefined,
  seen: readonly string[] = [],
): Schema | undefined {
  if (!input) return undefined
  const { $ref, ...own } = input
  if ($ref) {
    const schemas = spec?.components?.schemas as
      Record<string, Schema | undefined> | undefined
    const target = seen.includes($ref)
      ? undefined
      : schemas?.[$ref.replace('#/components/schemas/', '')]
    if (!target) return input
    return { ...resolveSchema(spec, target, [...seen, $ref]), ...own }
  }
  if (!input.allOf) return input
  const { allOf, ...rest } = input
  return [
    ...allOf.map((part) => resolveSchema(spec, part, seen)),
    rest,
  ].reduce<Schema>(
    (merged, part) => ({
      ...merged,
      ...part,
      properties: { ...merged.properties, ...part?.properties },
      required: [...(merged.required ?? []), ...(part?.required ?? [])],
    }),
    {},
  )
}

/** The references passed on the way into `input`, for following its parts. */
export const seenThrough = (input: Schema, seen: readonly string[]) =>
  input.$ref ? [...seen, input.$ref] : seen

/** The declared type, or what the other keywords say it must be. */
function declaredTypes(schema: Schema): string[] {
  if (schema.type) return [schema.type].flat()
  if (schema.properties || schema.additionalProperties) return ['object']
  if (schema.items) return ['array']
  if (schema.enum) return schema.enum.map((value) => typeof value)
  return ['any']
}

function typeLabels(
  spec: OpenAPISpec | null,
  input: Schema,
  seen: readonly string[],
): string[] {
  const schema = resolveSchema(spec, input, seen) ?? {}
  if (schema.$ref) return [refName(schema.$ref)]
  const next = seenThrough(input, seen)
  const members = schema.anyOf ?? schema.oneOf
  const labels = members
    ? members.flatMap((member) => typeLabels(spec, member, next))
    : schema.const !== undefined
      ? [JSON.stringify(schema.const)]
      : declaredTypes(schema).map((type) =>
          type === 'array'
            ? `array<${typeLabels(spec, schema.items ?? {}, next).join(' | ')}>`
            : type,
        )
  return [...new Set(schema.nullable ? [...labels, 'null'] : labels)]
}

/** A short type label: `string`, `array<integer>`, `string | null`, or the name of an unknown reference. */
export const schemaType = (
  spec: OpenAPISpec | null,
  schema: Schema | undefined,
) => (schema ? typeLabels(spec, schema, []).join(' | ') : 'unknown')

/** The values an enum allows, also when it is one member of a union or an array. */
export function allowedValues(
  spec: OpenAPISpec | null,
  input: Schema | undefined,
  seen: readonly string[] = [],
): unknown[] {
  const schema = resolveSchema(spec, input, seen)
  if (!input || !schema || schema.$ref) return []
  const next = seenThrough(input, seen)
  const parts = [
    ...(schema.anyOf ?? schema.oneOf ?? []),
    ...(schema.items ? [schema.items] : []),
  ]
  return [
    ...(schema.enum ?? []),
    ...parts.flatMap((part) => allowedValues(spec, part, next)),
  ]
}

export interface EndpointGroup {
  tag: string
  endpoints: APIEndpoint[]
}

/** Filters by summary, path or tag and groups by first tag, keeping spec order. */
export function groupEndpoints(
  endpoints: readonly APIEndpoint[],
  query: string,
  fallbackTag: string,
): EndpointGroup[] {
  const needle = query.trim().toLowerCase()
  const groups = new Map<string, APIEndpoint[]>()
  for (const endpoint of endpoints) {
    const matches =
      !needle ||
      endpoint.summary.toLowerCase().includes(needle) ||
      endpoint.path.toLowerCase().includes(needle) ||
      endpoint.tags?.some((tag) => tag.toLowerCase().includes(needle))
    if (!matches) continue
    const tag = endpoint.tags?.[0] ?? fallbackTag
    groups.set(tag, [...(groups.get(tag) ?? []), endpoint])
  }
  return [...groups].map(([tag, items]) => ({ tag, endpoints: items }))
}

/** Stable element id for an endpoint section, used by the table of contents. */
export const endpointAnchor = (endpoint: Pick<APIEndpoint, 'id'>) =>
  `api-${endpoint.id.replace(/[^\w-]/g, '-')}`

/** Base URL from the selected environment, its variables, or this origin. */
export function resolveBaseUrl(
  environmentBaseUrl: string | undefined,
  variables: Record<string, string>,
  origin: string,
): string {
  const candidate =
    environmentBaseUrl ||
    [
      'baseUrl',
      'base_url',
      'BASE_URL',
      'host',
      'HOST',
      'server',
      'SERVER',
      'url',
      'URL',
      'api_url',
      'API_URL',
    ]
      .map((name) => variables[name])
      .find(Boolean) ||
    origin
  return candidate.replace(/\/+$/, '')
}

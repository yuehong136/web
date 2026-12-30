import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { OpenAPISpec } from '@/types/api'
import { convertToAPIEndpoints } from '../../api-documentation-data'
import type { APIEndpoint, Schema } from '../../api-keys-types'
import { allowedValues, schemaType } from '../api-schema'
import {
  exampleValue,
  SAMPLE_LANGUAGES,
  sampleRequest,
} from '../request-samples'

const withSchemas = (schemas: Record<string, Schema>) =>
  ({ components: { schemas } }) as unknown as OpenAPISpec
const spec = withSchemas({
  Color: { type: 'string', enum: ['red', 'blue'] },
  Base: {
    type: 'object',
    required: ['id'],
    properties: { id: { type: 'string' } },
  },
  Leaf: {
    allOf: [
      { $ref: '#/components/schemas/Base' },
      { required: ['size'], properties: { size: { type: 'integer' } } },
    ],
  },
  Tree: {
    type: 'object',
    required: ['child'],
    properties: { child: { $ref: '#/components/schemas/Tree' } },
  },
  Nested: { type: 'array', items: { $ref: '#/components/schemas/Nested' } },
})
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` })

it.each<[string, Schema, string]>([
  [
    'optional',
    { anyOf: [{ type: 'string' }, { type: 'null' }] },
    'string | null',
  ],
  [
    'one of two shapes',
    {
      oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    },
    'string | array<string>',
  ],
  ['a list of types', { type: ['integer', 'null'] }, 'integer | null'],
  [
    'nullable of OpenAPI 3.0',
    { type: 'string', nullable: true },
    'string | null',
  ],
  ['an enum by its values', { enum: ['a', 'b'] }, 'string'],
  ['a constant', { const: 'chat' }, '"chat"'],
  ['parts folded together', ref('Leaf'), 'object'],
  ['a list of anything', { type: 'array' }, 'array<any>'],
  ['a free value', {}, 'any'],
  ['a list of itself', ref('Nested'), 'array<Nested>'],
  [
    'a nullable list',
    {
      anyOf: [
        {
          type: 'array',
          items: { anyOf: [{ type: 'string' }, { type: 'integer' }] },
        },
        { type: 'null' },
      ],
    },
    'array<string | integer> | null',
  ],
])('names the type of %s', (_, schema, label) => {
  expect(schemaType(spec, schema)).toBe(label)
})

it('finds the allowed values behind references, unions and lists', () => {
  expect(
    allowedValues(spec, {
      anyOf: [{ type: 'array', items: ref('Color') }, { type: 'null' }],
    }),
  ).toEqual(['red', 'blue'])
})

it('makes a value from what the schema says, and never loops', () => {
  expect(exampleValue(spec, ref('Leaf'))).toEqual({ id: 'YOUR_ID', size: 1 })
  expect(exampleValue(spec, ref('Tree'))).toEqual({ child: {} })
  expect(exampleValue(spec, { ...ref('Color'), default: 'blue' })).toBe('blue')
  expect(exampleValue(spec, { example: 7, default: 3 })).toBe(7)
  expect(exampleValue(spec, { anyOf: [{ type: 'null' }, ref('Color')] })).toBe(
    'red',
  )
  // Nothing is required, yet deleting with an empty body could mean "all".
  expect(
    exampleValue(spec, {
      type: 'object',
      properties: {
        dataset_ids: {
          anyOf: [
            { type: 'array', items: { type: 'string' } },
            { type: 'null' },
          ],
          default: null,
        },
        force: { type: 'boolean' },
      },
    }),
  ).toEqual({ dataset_ids: ['YOUR_DATASET_ID'] })
})

const upload: APIEndpoint = {
  id: 'upload',
  summary: 'Upload',
  method: 'POST',
  path: '/files/{folder_id}',
  parameters: [
    { name: 'folder_id', in: 'path', required: true, description: '' },
    {
      name: 'lang',
      in: 'query',
      required: true,
      description: '',
      example: 'a b',
    },
    { name: 'page', in: 'query', required: false, description: '' },
  ],
  requestBody: {
    content: {
      'multipart/form-data': {
        schema: {
          type: 'object',
          required: ['files', 'title'],
          properties: {
            files: {
              type: 'array',
              items: { type: 'string', format: 'binary' },
            },
            title: { type: 'string' },
            note: { type: 'string' },
          },
        },
      },
    },
  },
}

it('writes an upload in every language', () => {
  const request = sampleRequest(null, upload, 'https://h/files/{folder_id}')
  const { curl, python, node } = SAMPLE_LANGUAGES
  expect(curl.write(request))
    .toBe(`curl -X POST 'https://h/files/YOUR_FOLDER_ID?lang=a%20b' \\
  -H 'Authorization: Bearer YOUR_API_KEY' \\
  -F 'files=@document.pdf' \\
  -F 'title=Example'`)
  expect(python.write(request)).toBe(`# pip install requests
import requests

response = requests.post(
    "https://h/files/YOUR_FOLDER_ID?lang=a%20b",
    headers={"Authorization": "Bearer YOUR_API_KEY"},
    data={"title": "Example"},
    files=[("files", open("document.pdf", "rb"))],
)
print(response.text)`)
  expect(node.write(request)).toBe(`// request.mjs, Node.js 18 or later
import { readFile } from "node:fs/promises";

const form = new FormData();
form.append(
  "files",
  new Blob([await readFile("document.pdf")]),
  "document.pdf",
);
form.append("title", "Example");
const response = await fetch("https://h/files/YOUR_FOLDER_ID?lang=a%20b", {
  method: "POST",
  headers: {"Authorization": "Bearer YOUR_API_KEY"},
  body: form,
});
console.log(await response.text());`)
})

it('uses the literals of each language', () => {
  const json = { on: true, off: false, none: null, text: 'a"b' }
  const request = {
    method: 'PUT' as const,
    url: 'https://h/x',
    headers: { 'Content-Type': 'application/json' },
    json,
  }
  const python = SAMPLE_LANGUAGES.python.write(request)
  expect(python).toContain(
    'json={"on": True, "off": False, "none": None, "text": "a\\"b"}',
  )
  expect(python).not.toContain('Content-Type')
  expect(SAMPLE_LANGUAGES.node.write(request)).toContain(
    'JSON.stringify({"on": true, "off": false, "none": null, "text": "a\\"b"})',
  )
})

it('writes a complete request for every operation of the bundled document', () => {
  const text = readFileSync('public/openapi.json', 'utf8')
  const bundled = JSON.parse(text) as OpenAPISpec
  const endpoints = convertToAPIEndpoints(bundled)
  expect(endpoints).toHaveLength(58)
  for (const endpoint of endpoints) {
    const request = sampleRequest(
      bundled,
      endpoint,
      `https://h${endpoint.path}`,
    )
    const label = `${endpoint.method} ${endpoint.path}`
    // No path parameter is left open, and only a request with a body has one.
    expect(request.url, label).not.toMatch(/[{}]/)
    const contents = Object.keys(endpoint.requestBody?.content ?? {})
    expect(request.json !== undefined, label).toBe(
      contents.includes('application/json'),
    )
    expect(request.form !== undefined, label).toBe(
      contents.includes('multipart/form-data'),
    )
    if (request.json !== undefined)
      expect(Object.keys(request.json as object).length, label).toBeGreaterThan(
        0,
      )
  }
  // It is published with the app: no personal contact, no retired name.
  expect(text).not.toMatch(/multi-?rag|notion\.site|@[\w.]+\.com/i)
  expect(bundled.info).not.toHaveProperty('contact')
})

it('documents one bounded window for all published lists and dataset filters', () => {
  const spec = JSON.parse(
    readFileSync('public/openapi.json', 'utf8'),
  ) as OpenAPISpec
  const endpoints = convertToAPIEndpoints(spec)
  for (const path of [
    '/agents',
    '/agents/{canvas_id}/sessions',
    '/chats',
    '/chats/{chat_id}/sessions',
    '/datasets',
    '/datasets/{dataset_id}/documents',
    '/datasets/{dataset_id}/documents/{document_id}/chunks',
    '/files',
  ]) {
    const endpoint = endpoints.find(
      (item) => item.method === 'GET' && item.path === '/api/v1' + path,
    )
    const fields = Object.fromEntries(
      (endpoint?.parameters ?? []).map((item) => [item.name, item.schema]),
    )
    expect(fields.page, path).toMatchObject({
      type: 'integer',
      minimum: 1,
      default: 1,
    })
    expect(fields.page_size, path).toMatchObject({
      type: 'integer',
      minimum: 1,
      maximum: 100,
      default: 30,
    })
    expect(fields).not.toHaveProperty('security_scopes')
    if (path === '/datasets') {
      expect(fields.type?.description).toContain('filter')
      expect(fields.ids?.description).toContain('type=filter')
      expect(fields.owner_ids).toBeDefined()
      expect(fields.include_parsing_status?.default).toBe(false)
    }
    if (path === '/agents/{canvas_id}/sessions') {
      expect(fields).toHaveProperty('id')
      expect(fields).toHaveProperty('user_id')
      expect(fields).not.toHaveProperty('exp_user_id')
      expect(fields.keywords?.description).toContain('ID')
      const read = JSON.parse(readFileSync('public/openapi.json', 'utf8'))
        .paths['/api/v1' + path].get
      expect(
        read.responses['200'].content['application/json'].schema.properties,
      ).toMatchObject({ total: { type: 'integer' }, data: { type: 'array' } })
    }
    if (path === '/agents') {
      expect(fields.keywords).toBeDefined()
      expect(fields.title).toBeUndefined()
      expect(fields.id).toBeUndefined()
    }
  }
})

it('writes requests for current execution, session, log and retrieval routes using the right credentials', () => {
  const spec = JSON.parse(
    readFileSync('public/openapi.json', 'utf8'),
  ) as OpenAPISpec
  const endpoints = convertToAPIEndpoints(spec)
  function sample(path: string, method: APIEndpoint['method']) {
    const endpoint = endpoints.find(
      (item) => item.method === method && item.path === '/api/v1' + path,
    )
    if (!endpoint) throw new Error('Undocumented ' + method + ' ' + path)
    return sampleRequest(spec, endpoint, 'https://h' + endpoint.path)
  }
  const run = sample('/agents/chat/completions', 'POST')
  expect(run.headers.Authorization).toBe('Bearer YOUR_SESSION_TOKEN')
  expect(run.json).toEqual({
    agent_id: 'YOUR_AGENT_ID',
    query: 'What can you do?',
    stream: false,
  })
  expect(sample('/agents/{canvas_id}/sessions', 'POST').json).toEqual({
    name: 'Example',
    release: false,
  })
  expect(
    sample('/agents/{canvas_id}/sessions/{session_id}', 'DELETE').url,
  ).toBe('https://h/api/v1/agents/YOUR_CANVAS_ID/sessions/YOUR_SESSION_ID')
  expect(
    sample('/agents/{canvas_id}/logs/{message_id}', 'GET').headers
      .Authorization,
  ).toBe('Bearer YOUR_SESSION_TOKEN')
  expect(
    sample('/agentbots/{agent_id}/logs/{message_id}', 'GET').headers
      .Authorization,
  ).toBe('Bearer YOUR_BETA_TOKEN')
  expect(sample('/retrieval', 'POST').json).toEqual({
    question: 'What can you do?',
    dataset_ids: ['YOUR_DATASET_ID'],
  })
  const shared = sample('/searchbots/retrieval', 'POST')
  expect(shared.headers.Authorization).toBe('Bearer YOUR_BETA_TOKEN')
  expect(shared.json).toEqual({
    kb_id: 'YOUR_KB_ID',
    question: 'What can you do?',
  })
  const sharedBody =
    spec.components?.schemas?.SearchBotRetrievalTestRequest.properties
  expect(sharedBody.page).toMatchObject({ default: 1, minimum: 1 })
  expect(sharedBody.size).toMatchObject({
    default: 30,
    minimum: 1,
    maximum: 100,
  })
  expect(sharedBody).not.toHaveProperty('page_size')
  for (const path of [
    '/agents/{agent_id}/completions',
    '/agents_openai/{agent_id}/chat/completions',
    '/searchbots/retrieval_test',
    '/searchbots/retrieval-test',
  ]) {
    expect(spec.paths['/api/v1' + path]).toBeUndefined()
  }
})

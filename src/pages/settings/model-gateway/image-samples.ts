import type { GatewayCatalogModel } from '@/api/model-gateway'
import { isCallable } from './catalog'
import { shell } from './samples'

export type SampleAction =
  | 'chat'
  | 'images'
  | 'imageEdits'
  | 'videos'
  | 'transcriptions'
  | 'realtime'
  | 'speech'

export function sampleModels(
  models: GatewayCatalogModel[],
  action: SampleAction,
) {
  return models.filter((model) => {
    if (!isCallable(model)) return false
    const { endpoints, provider } = model
    if (action === 'chat') {
      // Older catalogs reported only the protocol and servable capabilities.
      return (
        endpoints?.includes('chat.completions') ??
        (model.servable_types.includes('chat') &&
          model.protocol !== 'anthropic')
      )
    }
    if (!endpoints) return false
    if (action === 'videos') return endpoints.includes('videos')
    if (action === 'transcriptions')
      return endpoints.includes('audio.transcriptions')
    if (action === 'realtime') return endpoints.includes('realtime')
    if (action === 'speech') return endpoints.includes('audio.speech')
    if (action === 'images' || provider === 'VolcEngine')
      return endpoints.includes('images.generations')
    return endpoints.includes('images.edits')
  })
}

// An alias can route to both Ark and OpenAI. Pick a deployment-specific
// name from the catalog for image calls, whose wire formats can differ.
export function imageCallName(model: GatewayCatalogModel) {
  const shared = model.pools?.some((pool) => pool.name === model.call_name)
  return shared
    ? (model.names.find(
        (name) => !model.pools?.some((pool) => pool.name === name),
      ) ?? model.call_name)
    : model.call_name
}

interface ImageSample {
  baseUrl: string
  model: string
  prompt: string
  edit: boolean
  ark: boolean
}

const json = JSON.stringify

// Native providers may return JPEG or WebP bytes without a format field.
const saveImage = [
  'ext = {"/9j/": "jpg", "UklG": "webp"}.get(image[:4], "png")',
  'Path("output." + ext).write_bytes(base64.b64decode(image))',
]

export function pythonImageSample({
  baseUrl,
  model,
  prompt,
  edit,
  ark,
}: ImageSample) {
  const multipart = edit && !ark
  return [
    'import base64, os',
    'from pathlib import Path',
    'from openai import OpenAI',
    '',
    'client = OpenAI(',
    `    base_url=${json(baseUrl)},`,
    '    api_key=os.environ["GATEWAY_API_KEY"],',
    '    max_retries=0,',
    ')',
    ...(edit && ark
      ? [
          'ref = base64.b64encode(Path("input.png").read_bytes()).decode("ascii")',
        ]
      : []),
    `reply = client.images.${multipart ? 'edit' : 'generate'}(`,
    `    model=${json(model)},`,
    `    prompt=${json(prompt)},`,
    ...(multipart ? ['    image=Path("input.png"),'] : []),
    ...(ark ? ['    response_format="b64_json",'] : []),
    ...(edit && ark
      ? ['    extra_body={"image": ["data:image/png;base64," + ref]},']
      : []),
    ')',
    'image = reply.data[0].b64_json',
    ...saveImage,
  ].join('\n')
}

export function nodeImageSample({
  baseUrl,
  model,
  prompt,
  edit,
  ark,
}: ImageSample) {
  const multipart = edit && !ark
  const url = baseUrl + (multipart ? '/images/edits' : '/images/generations')
  return [
    `import { ${edit ? 'readFile, ' : ''}writeFile } from 'node:fs/promises'`,
    '',
    'const key = process.env.GATEWAY_API_KEY',
    "if (!key) throw new Error('GATEWAY_API_KEY')",
    "const headers = { Authorization: 'Bearer ' + key }",
    ...(multipart
      ? [
          'const body = new FormData()',
          `body.append('model', ${json(model)})`,
          `body.append('prompt', ${json(prompt)})`,
          "const image = new Blob([await readFile('input.png')], { type: 'image/png' })",
          "body.append('image', image, 'input.png')",
        ]
      : [
          "headers['Content-Type'] = 'application/json'",
          'const body = JSON.stringify({',
          `  model: ${json(model)},`,
          `  prompt: ${json(prompt)},`,
          ...(ark ? ["  response_format: 'b64_json',"] : []),
          ...(edit
            ? [
                "  image: ['data:image/png;base64,' + (await readFile('input.png')).toString('base64')],",
              ]
            : []),
          '})',
        ]),
    `const reply = await fetch(${json(url)}, { method: 'POST', headers, body })`,
    'if (!reply.ok) throw new Error(String(reply.status))',
    'const { data } = await reply.json()',
    'const encoded = data[0].b64_json',
    "const ext = { '/9j/': 'jpg', UklG: 'webp' }[encoded.slice(0, 4)] || 'png'",
    "await writeFile('output.' + ext, Buffer.from(encoded, 'base64'))",
  ].join('\n')
}

export function curlImageSample({
  baseUrl,
  model,
  prompt,
  edit,
  ark,
}: ImageSample) {
  const multipart = edit && !ark
  const url = baseUrl + (multipart ? '/images/edits' : '/images/generations')
  const body = json({
    model,
    prompt,
    ...(ark ? { response_format: 'b64_json' } : {}),
  })
  // Pipe the encoded file straight to curl. A data URL can exceed argv limits.
  const encode = [
    'import base64, json',
    'from pathlib import Path',
    `body = ${body}`,
    'ref = base64.b64encode(Path("input.png").read_bytes()).decode("ascii")',
    'body["image"] = ["data:image/png;base64," + ref]',
    'print(json.dumps(body))',
  ].join('\n')
  const save = [
    'import base64, json, sys',
    'from pathlib import Path',
    'image = json.load(sys.stdin)["data"][0]["b64_json"]',
    ...saveImage,
  ].join('\n')
  return [
    // Keep UTF-8 prompts out of native curl's Windows argument conversion.
    edit && ark
      ? `python3 -c ${shell(encode)} |`
      : `printf '%s' ${shell(multipart ? prompt : body)} |`,
    `curl -fsS ${shell(url)} \\`,
    '  -H "Authorization: Bearer ${GATEWAY_API_KEY:?}" \\',
    ...(multipart
      ? [
          `  --form-string ${shell('model=' + model)} \\`,
          "  -F 'prompt=<-' \\",
          "  -F 'image=@input.png;type=image/png' |",
        ]
      : ["  -H 'Content-Type: application/json' \\", '  --data-binary @- |']),
    `python3 -c ${shell(save)}`,
  ].join('\n')
}

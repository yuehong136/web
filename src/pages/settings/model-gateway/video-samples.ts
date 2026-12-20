import { shell, type SampleInput } from './samples'

type VideoInput = Pick<SampleInput, 'baseUrl' | 'model' | 'prompt'> & {
  videoSize: string
}

// One submission. A delayed copy can recover on the existing job, so check
// its status without creating another video or retrying a paid POST.
const pending = ['submitting', 'queued', 'running', 'copying', 'copy_failed']
const attempts = 120
const body = ({ model, prompt, videoSize }: VideoInput) =>
  JSON.stringify({ model, prompt, seconds: 5, size: videoSize })

export function pythonVideoSample(sample: VideoInput) {
  return [
    'import json, os, shutil, time, uuid',
    'from urllib.parse import quote',
    'from urllib.request import Request, urlopen',
    '',
    `url = ${JSON.stringify(sample.baseUrl + '/videos')}`,
    'auth = {"Authorization": "Bearer " + os.environ["GATEWAY_API_KEY"]}',
    'key = os.getenv("VIDEO_REQUEST_ID") or uuid.uuid4().hex',
    'print("VIDEO_REQUEST_ID=" + key, flush=True)',
    `data = ${body(sample)}`,
    'headers = {**auth, "Content-Type": "application/json", "Idempotency-Key": key}',
    'with urlopen(Request(url, json.dumps(data).encode(), headers), timeout=90) as response:',
    '    job = url + "/" + quote(json.load(response)["id"], safe="")',
    'print(job, flush=True)',
    `for _ in range(${attempts}):`,
    '    with urlopen(Request(job, headers=auth), timeout=30) as response:',
    '        status = json.load(response)["status"]',
    '    if status == "succeeded":',
    '        break',
    `    if status not in ${JSON.stringify(pending)}:`,
    '        raise RuntimeError(status)',
    '    time.sleep(5)',
    'else:',
    '    raise TimeoutError(job)',
    'with urlopen(Request(job + "/content", headers=auth), timeout=180) as video:',
    '    with open("output.mp4", "wb") as out:',
    '        shutil.copyfileobj(video, out)',
  ].join('\n')
}

export function nodeVideoSample(sample: VideoInput) {
  return [
    "import { randomUUID } from 'node:crypto'",
    "import { createWriteStream } from 'node:fs'",
    "import { pipeline } from 'node:stream/promises'",
    "import { setTimeout as wait } from 'node:timers/promises'",
    '',
    `const url = ${JSON.stringify(sample.baseUrl + '/videos')}`,
    'const token = process.env.GATEWAY_API_KEY',
    "if (!token) throw new Error('GATEWAY_API_KEY')",
    "const auth = { Authorization: 'Bearer ' + token }",
    'const key = process.env.VIDEO_REQUEST_ID || randomUUID()',
    "console.log('VIDEO_REQUEST_ID=' + key)",
    'async function request(url, options = {}) {',
    '  const r = await fetch(url, { headers: auth, ...options, signal: AbortSignal.timeout(180000) })',
    '  if (!r.ok) throw new Error(String(r.status))',
    '  return r',
    '}',
    'const response = await request(url, {',
    "  method: 'POST',",
    "  headers: { ...auth, 'Content-Type': 'application/json', 'Idempotency-Key': key },",
    `  body: JSON.stringify(${body(sample)}),`,
    '})',
    "const job = url + '/' + encodeURIComponent((await response.json()).id)",
    'console.log(job)',
    `const pending = ${JSON.stringify(pending)}`,
    `for (let i = 0; i < ${attempts}; i++) {`,
    '  const { status } = await (await request(job)).json()',
    "  if (status === 'succeeded') {",
    "    const video = await request(job + '/content')",
    "    await pipeline(video.body, createWriteStream('output.mp4'))",
    '    break',
    '  }',
    '  if (!pending.includes(status)) throw new Error(status)',
    `  if (i === ${attempts - 1}) throw new Error(job)`,
    '  await wait(5000)',
    '}',
  ].join('\n')
}

export function curlVideoSample(sample: VideoInput) {
  const readId =
    'import json, sys, urllib.parse; print(urllib.parse.quote(json.load(sys.stdin)["id"], safe=""))'
  const readStatus = 'import json, sys; print(json.load(sys.stdin)["status"])'
  return [
    '(',
    'set -eu',
    `url=${shell(sample.baseUrl + '/videos')}`,
    'auth="Authorization: Bearer ${GATEWAY_API_KEY:?}"',
    "key=${VIDEO_REQUEST_ID:-$(python3 -c 'import uuid; print(uuid.uuid4().hex)')}",
    'echo "VIDEO_REQUEST_ID=$key"',
    `reply=$(printf '%s' ${shell(body(sample))} | curl -fsS --max-time 90 "$url" -H "$auth" \\`,
    '  -H "Idempotency-Key: $key" -H "Content-Type: application/json" \\',
    '  --data-binary @-)',
    `id=$(printf '%s' "$reply" | python3 -c ${shell(readId)})`,
    'job="$url/$id"',
    'echo "$job"',
    'i=0',
    `while [ "$i" -lt ${attempts} ]; do`,
    '  reply=$(curl -fsS --max-time 30 "$job" -H "$auth")',
    `  status=$(printf '%s' "$reply" | python3 -c ${shell(readStatus)})`,
    '  case "$status" in',
    '    succeeded) curl -fsS --max-time 180 "$job/content" -H "$auth" -o output.mp4; exit 0 ;;',
    `    ${pending.join('|')}) sleep 5 ;;`,
    '    *) echo "$status" >&2; exit 1 ;;',
    '  esac',
    '  i=$((i + 1))',
    'done',
    'echo "$job" >&2',
    'exit 1',
    ')',
  ].join('\n')
}

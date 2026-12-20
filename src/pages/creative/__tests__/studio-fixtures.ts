import type { SceneRun } from '@/api/creative-runs'
import { newId } from '@/api/creative'
import type { Card, Receipt } from '@/api/creative-jobs'
import type { ImageModel } from '@/pages/images/draft'
import { libraryOf } from '../desk'
import { appendShots, placeAudio } from '../timeline'
import type {
  Asset,
  Cut,
  Snapshot,
  Preview,
  Revision,
  StudioCapabilities,
} from '@/api/creative-document'
const now = '2026-12-20T09:00:00Z'
const space = { owner: 'me', pid: newId() }
const caps: StudioCapabilities = {
  enabled: true,
  planner: true,
  media: true,
  fps: 24,
  fonts: [],
  formats: { wide: [1280, 720], tall: [720, 1280], square: [1024, 1024] },
}
const picture: Asset = {
  id: newId(),
  kind: 'image',
  properties: { width: 1280, height: 720, frames: 0, sound: false },
  created_at: now,
  size: 12,
  digest: '0'.repeat(64),
  variants: ['original'],
  name: 'Still',
  origin: { kind: 'upload' },
}
const alternate = { ...picture, id: newId(), name: 'Alternate' }
const audio: Asset = {
  ...picture,
  id: newId(),
  kind: 'audio',
  name: 'Sound',
  properties: { ...picture.properties, frames: 132, sound: true },
}
const library = libraryOf([picture, alternate, audio])
const blank: Cut = {
  schema_version: 'studio/1',
  format: 'wide',
  board: { format: 'wide', color: '#112233', layers: [] },
  audio: [],
  shots: [],
  clips: [],
}
const documentA = appendShots({ ...blank, audio: [placeAudio([], audio, 0)] }, [
  { asset: picture, title: 'A' },
  { asset: picture, title: 'B' },
]).document
const rev: Revision = {
  id: newId(),
  label: 'Initial',
  number: 1,
  branch_id: newId(),
  parent_id: null,
  created_at: now,
  document: documentA,
}
const data: Snapshot = {
  project: { id: space.pid, title: 'Fixture', updated_at: now },
  branches: [{ id: rev.branch_id, title: 'Main', updated_at: now, head: 1 }],
  assets: [...library.values()],
  history: [rev],
  revision: rev,
}
const card: Card = {
  asset_id: alternate.id,
  scene: 'Place',
  title: 'Detail',
  note: '',
  frames: 48,
}
const receipt: Receipt = {
  id: newId(),
  revision_id: rev.id,
  kind: 'plan',
  state: 'complete',
  error: null,
  created_at: now,
  model: 'planner',
  items: [card],
  clip_id: null,
  bytes: null,
  sha256: null,
  tokens: 20,
  cost_usd: null,
  price_source: null,
}
const model: ImageModel = {
  id: newId(),
  name: 'sketch',
  provider_name: 'OpenAI',
  provider_id: 'test',
  instance_id: 'a',
  instance_name: 'studio',
  max_tokens: 0,
  status: 'active',
  effective_status: 'active',
  is_tools: false,
  model_types: ['image_generation'],
  image_generation: {
    parameters: {
      size: { type: 'string', examples: ['auto', '1024x1024'] },
      quality: { type: 'string', enum: ['low', 'high'] },
    },
    size_limits: {
      min_pixels: 655360,
      max_pixels: 8294400,
      max_ratio: 3,
      step: 16,
      max_edge: 3840,
      presets: ['auto'],
    },
    per_request: [],
  },
}
const preview: Preview = {
  base: rev.id,
  proof: '5'.repeat(64),
  dispatches: 0,
  impact: {
    board: false,
    shots: true,
    duration: 192,
    previous_duration: 144,
    placements: [],
  },
}

export {
  space,
  caps,
  picture,
  alternate,
  audio,
  library,
  blank,
  documentA,
  rev,
  data,
  card,
  receipt,
  model,
  preview,
}

export function frozenRun(grouped: Cut) {
  const id = newId(),
    target = grouped.clips[0].script!.scene_id!
  const row: SceneRun = {
    id,
    revision_id: data.revision.id,
    model: null,
    proof: '0'.repeat(64),
    epoch: 1,
    until: 0,
    state: 'paused',
    selection: {
      revision_id: data.revision.id,
      mode: 'preview',
      language: 'zh',
      voice: null,
      model_id: null,
      targets: [target],
      fields: [],
    },
    created_at: data.revision.created_at,
    updated_at: data.revision.created_at,
    steps: [
      {
        samples: 144000,
        cached: false,
        estimate_micros: 0,
        clip_id: grouped.clips[0].id,
        state: 'pending',
        target_id: target,
        scene_id: target,
      },
    ],
  }
  const summary = {
    ...row,
    mode: row.selection.mode,
    voice: null,
    number: 1,
    ready: 0,
    total: 1,
    uncertain: 0,
  }
  return { id, row, summary }
}

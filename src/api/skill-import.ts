import { z } from 'zod'
import { APIError, apiClient } from '@/api/client'
import { API_BASE_URL } from '@/constants'
import {
  acceptedRelease,
  rejectedRelease,
  clawAddress,
  clawRepository,
} from '@/api/skill-registry'
import { skillResponse } from '@/api/skill-response'
import {
  acceptedSkillOperationSchema,
  type AcceptedSkillOperation,
} from '@/api/skill-types'

const digest = z.string().regex(/^[a-f0-9]{64}$/)
const id = z.string().regex(/^[a-f0-9]{32}$/)
const path = z
  .string()
  .min(1)
  .refine((v) => Array.from(v).length <= 512)
const safePath = path.refine(
  (v) =>
    !v.includes('\\') &&
    v.split('/').every((part) => part && part !== '.' && part !== '..'),
)
const rootPath = z.union([z.literal('.'), safePath])
const bytes = z
  .int()
  .min(0)
  .max(50 * 1024 * 1024)
const optional = z.string().max(360).nullable()
const origin = {
  provider: z.enum([
    'github',
    'skills.sh',
    'clawhub',
    'markdown',
    'zip',
    'directory',
  ]),
  repository: z.string().max(193).nullable(),
  revision: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .nullable(),
}
const sourceValid = (x: {
  provider: string
  repository: string | null
  revision: string | null
}) =>
  x.provider === 'clawhub'
    ? !x.revision && clawRepository.safeParse(x.repository).success
    : x.provider === 'github' || x.provider === 'skills.sh'
      ? !!x.repository &&
        /^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_.-]{1,100}$/.test(x.repository) &&
        !!x.revision &&
        !['.', '..'].includes(x.repository.split('/')[1])
      : !x.repository && !x.revision
const finding = z.strictObject({
  code: z.string().regex(/^[a-z_]+$/),
  file: path,
  level: z.enum(['review', 'block']),
})
const dependency = z.strictObject({
  kind: z.enum(['node', 'python', 'skill', 'tool']),
  name: z.string().min(1).max(96),
  version: optional,
  file: path,
  evidence: z.enum(['inferred', 'declared']),
})
const inspection = z
  .strictObject({
    format: z.literal(1),
    ...origin,
    root: rootPath,
    registry: acceptedRelease.optional(),
    author: optional,
    license: optional,
    license_file: path.nullable(),
    declared_version: optional,
    guidance: z.boolean(),
    suggestible: z.boolean(),
    decision: z.enum(['text', 'review', 'blocked']),
    findings: z.array(finding).max(96),
    dependencies: z.array(dependency).max(96),
  })
  .refine(sourceValid)
  .refine(
    (d) =>
      (d.provider === 'clawhub'
        ? !!d.registry && d.root === '.'
        : !d.registry) &&
      !!d.registry?.warnings.length ===
        d.findings.some((f) => f.code === 'registry_warning') &&
      (d.decision === 'blocked') ===
        d.findings.some((f) => f.level === 'block') &&
      (d.decision === 'text') === !d.findings.length &&
      (!d.suggestible || d.guidance) &&
      (d.decision !== 'blocked' || !d.guidance),
  )
const related = z
  .array(
    z.strictObject({
      name: z.string(),
      parent: z.string(),
      version: optional,
      active: optional,
      digest: digest.nullable(),
      status: z.enum([
        'cycle',
        'limit',
        'missing',
        'found',
        'unreviewed',
        'mismatch',
      ]),
    }),
  )
  .max(16)
const paths = z.array(path).max(1000)
const difference = z.strictObject({
  previous: z
    .strictObject({
      version: z.string(),
      id,
      digest,
      reviewed: z.boolean(),
      active: z.boolean().optional(),
    })
    .nullable(),
  added: paths,
  removed: paths,
  changed: paths,
  new_requirements: paths,
  removed_requirements: paths,
  new_findings: paths,
  source_changed: z.boolean(),
})
const review = z
  .strictObject({
    name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    version: z.string(),
    description: z.string(),
    inspection,
    difference,
    related,
    conflict: z.boolean(),
    digest,
    receipt: digest,
    excerpt: z.string().max(32768),
    truncated: z.boolean(),
    files: z
      .array(z.strictObject({ path: safePath, sha256: digest, size: bytes }))
      .min(1)
      .max(1000),
  })
  .refine((r) => {
    const paths = new Set(r.files.map((f) => f.path))
    const i = r.inspection
    return (
      paths.size === r.files.length &&
      paths.has('SKILL.md') &&
      (!i.license_file || paths.has(i.license_file)) &&
      i.findings.every((f) => paths.has(f.file)) &&
      i.dependencies.every((d) => paths.has(d.file)) &&
      r.difference.added.every((f) => paths.has(f)) &&
      r.difference.changed.every((f) => paths.has(f)) &&
      r.difference.removed.every((f) => !paths.has(f))
    )
  })
export const importPreview = z
  .strictObject({
    ...origin,
    choices: z
      .array(
        z.strictObject({
          path: rootPath,
          bytes,
          files: z.int().min(1).max(1000),
        }),
      )
      .max(100),
    rejected: rejectedRelease.optional(),
    selected: path.nullable(),
    review: review.nullable(),
  })
  .refine(sourceValid)
  .refine((p) => {
    if (new Set(p.choices.map((c) => c.path)).size !== p.choices.length)
      return false
    const r = p.review
    if (p.rejected)
      return p.provider === 'clawhub' && !r && !p.selected && !p.choices.length
    if (
      p.provider === 'clawhub' &&
      (!r || p.selected !== '.' || p.choices.length !== 1)
    )
      return false
    if (!r) return !p.selected && p.choices.length > 1
    const c = p.choices.find((c) => c.path === p.selected)
    return (
      !!c &&
      c.files === r.files.length &&
      c.bytes === r.files.reduce((n, file) => n + file.size, 0) &&
      r.inspection.provider === p.provider &&
      r.inspection.repository === p.repository &&
      r.inspection.revision === p.revision &&
      r.inspection.root === p.selected
    )
  })
const record = z.strictObject({
  version_id: id,
  digest,
  related,
  inspection: inspection.nullable(),
})
export type Inspection = z.infer<typeof inspection>
export type SkillReview = z.infer<typeof review>
export type ImportPreview = z.infer<typeof importPreview>
export type ImportSource = {
  kind: 'github' | 'clawhub' | 'zip' | 'markdown' | 'directory'
  locator?: string
  revision?: string
  release?: string
  paths?: string[]
  root?: string
  version: string
}
export interface ImportInput {
  spec: ImportSource
  files: File[]
}
const baseURL = API_BASE_URL + '/api'
const url = (space: string) => '/v1/skill-assets/spaces/' + id.parse(space)
function verify(v: boolean) {
  if (!v)
    throw new APIError(502, 'INVALID_SKILL_RESPONSE', 'Import receipt mismatch')
}
export function choosePackage(
  input: ImportInput,
  p: ImportPreview,
  root: string,
): ImportInput {
  verifyPreview(input, p)
  verify(p.choices.some((c) => c.path === root))
  // A tree URL fixes its own subdirectory. Choosing a sibling keeps the commit, but drops that hint.
  const locator =
    p.provider === 'github' && root !== p.selected && p.repository
      ? p.repository
      : input.spec.locator
  return {
    ...input,
    spec: {
      ...input.spec,
      locator,
      revision: p.revision ?? undefined,
      ...(p.review?.inspection.registry && {
        release: p.review.inspection.registry.release,
      }),
      root,
    },
  }
}
function verifyPreview(input: ImportInput, p: ImportPreview) {
  const spec = input.spec
  if (spec.kind === 'clawhub') {
    const pin = p.review?.inspection.registry ?? p.rejected
    verify(
      !input.files.length &&
        !spec.paths &&
        !!pin &&
        !spec.revision &&
        !!p.repository &&
        clawAddress(spec.locator ?? '') === p.repository &&
        (!spec.release || pin?.release === spec.release) &&
        (!spec.root || spec.root === '.'),
    )
  } else verify(!spec.release)
  if (spec.kind === 'github') {
    const ref = spec.locator ?? ''
    const catalog = ref.startsWith('https://skills.sh/')
    const [owner, repo, path, revision, ...hint] = ref
      .replace(/^https:\/\/(?:github\.com|skills\.sh)\//, '')
      .replace(/\/$/, '')
      .split('/')
    verify(
      p.provider === (catalog ? 'skills.sh' : 'github') &&
        p.repository === owner + '/' + repo,
    )
    if (catalog) {
      verify(
        !!path && p.choices.every((c) => c.path.split('/').at(-1) === path),
      )
    } else {
      if (revision && /^[a-f0-9]{40}$/.test(revision))
        verify(revision === p.revision)
      if (hint.length) {
        let target: string
        try {
          target = decodeURIComponent(hint.join('/')).normalize('NFC')
        } catch {
          throw new APIError(422, 'INVALID_IMPORT_SOURCE', 'Invalid source')
        }
        if (target === 'SKILL.md') target = '.'
        else if (target.endsWith('/SKILL.md')) target = target.slice(0, -9)
        verify(p.selected === target)
      }
    }
  }
  verify(
    (p.provider === 'skills.sh' ? 'github' : p.provider) === spec.kind &&
      (!spec.revision || p.revision === spec.revision) &&
      (!spec.root || p.selected === spec.root || !!p.rejected) &&
      (!p.review || p.review.version === spec.version),
  )
}
export const skillImports = {
  async preview(space: string, input: ImportInput, signal?: AbortSignal) {
    const result = await apiClient.uploadRepeated<ImportPreview>(
      url(space) + '/imports/preview',
      'file',
      input.files,
      { source: JSON.stringify(input.spec) },
      {
        baseURL,
        signal,
        timeout: 120000,
        readResponse: skillResponse(importPreview),
      },
    )
    verifyPreview(input, result)
    return result
  },
  install(space: string, input: ImportInput, p: ImportPreview, key: string) {
    verifyPreview(input, p)
    if (
      !p.selected ||
      !p.review ||
      p.review.conflict ||
      p.review.inspection.decision === 'blocked'
    )
      throw new APIError(409, 'IMPORT_CHANGED', 'Preview required')
    const { spec, files } = choosePackage(input, p, p.selected)
    return apiClient.uploadRepeated<AcceptedSkillOperation>(
      url(space) + '/imports/install',
      'file',
      files,
      { source: JSON.stringify({ ...spec, expected: p.review.receipt }) },
      {
        baseURL,
        headers: { 'Idempotency-Key': key },
        timeout: 120000,
        readResponse: skillResponse(acceptedSkillOperationSchema, 202),
      },
    )
  },
  async record(
    space: string,
    version: string,
    hash: string,
    signal?: AbortSignal,
  ) {
    const result = await apiClient.get<z.infer<typeof record>>(
      url(space) + '/versions/' + id.parse(version) + '/inspection',
      { baseURL, signal, readResponse: skillResponse(record) },
    )
    verify(result.version_id === version && result.digest === hash)
    return result
  },
}

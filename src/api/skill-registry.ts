import { z } from 'zod'
import { skillVersion } from './skill-version'

const identity = /^([a-z0-9][a-z0-9_-]{0,63})\/([a-z0-9][a-z0-9_-]{0,127})$/
export const clawRepository = z.string().regex(identity)
export function clawAddress(value: string) {
  if (!/^[!-~]+$/.test(value)) return
  const pair = value.toLowerCase()
  const key = pair.startsWith('@')
    ? pair.slice(1)
    : pair
        .match(/^https:\/\/clawhub\.ai\/([^/]+)\/skills\/([^/]+)\/?$/)
        ?.slice(1)
        .join('/')
  return key && identity.test(key) ? key : undefined
}

const digest = z.string().regex(/^[a-f0-9]{64}$/)
const time = z.int().positive().lt(100_000_000_000_000)
const status = z.enum([
  'clean',
  'suspicious',
  'malicious',
  'pending',
  'error',
  'unknown',
])
const warning = z.enum([
  'purpose_capability',
  'instruction_scope',
  'install_mechanism',
  'environment_proportionality',
  'persistence_privilege',
  'other',
])
const registry = z.strictObject({
  release: skillVersion,
  published_at: time,
  publisher_sha256: digest,
  license: z
    .string()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9 +.()-]{0,95}$/)
    .nullable(),
  reason: z
    .enum([
      'moderation',
      'verification',
      'suspicious',
      'conflict',
      'incomplete',
    ])
    .nullable(),
  verified: z.boolean(),
  status,
  clawscan: status,
  skillspector: status,
  warnings: z
    .array(warning)
    .max(6)
    .refine((v) => v.length === new Set(v).size),
  checked_at: time.nullable(),
  reported_sha256: digest.nullable(),
  archive_sha256: digest.nullable(),
})

export const acceptedRelease = registry.refine(
  (r) =>
    !r.reason &&
    r.verified &&
    !!r.archive_sha256 &&
    !!r.checked_at &&
    r.status === 'clean' &&
    r.clawscan === 'clean' &&
    r.skillspector === 'clean',
)
export const rejectedRelease = registry.refine(
  (r) => !!r.reason && !r.archive_sha256,
)
export type RegistryEvidence = z.infer<typeof registry>

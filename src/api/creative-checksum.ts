import { SKILL_DIGEST } from '@/api/skill-identifiers'
import type { PerformanceTake } from '@/api/creative-performance'
import type { SkillPackage } from '@/api/creative-recipes'

export async function matchesChecksum(blob: Blob, expected: string) {
  return matchesBytes(await blob.arrayBuffer(), expected)
}

async function matchesBytes(input: ArrayBuffer, expected: string) {
  return (await hexDigest(input)) === expected
}

async function hexDigest(input: ArrayBuffer) {
  if (!globalThis.crypto?.subtle) return undefined
  const bytes = await crypto.subtle.digest(SKILL_DIGEST, input)
  return Array.from(new Uint8Array(bytes), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
}

export function attemptReference(key: string) {
  return hexDigest(
    new TextEncoder().encode(JSON.stringify(['studio-attempt/1', key])).buffer,
  )
}

// Native identities use compact, sorted UTF-8 JSON. Recipe keys are ASCII and numbers are integers.
export function matchesPackage(pack: SkillPackage, expected: string) {
  return matchesPayload(pack, expected)
}

export function matchesPerformance(take: PerformanceTake, expected: string) {
  return matchesPayload(take, expected)
}
function matchesPayload(
  pack: SkillPackage | PerformanceTake,
  expected: string,
) {
  const serialized = JSON.stringify(pack, (_key, v: unknown) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v
    return Object.fromEntries(
      Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    )
  })
  return matchesBytes(new TextEncoder().encode(serialized).buffer, expected)
}

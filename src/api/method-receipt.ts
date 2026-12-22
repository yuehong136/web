import { SKILL_DIGEST, SKILL_ENTRY } from '@/api/skill-identifiers'
import type { MethodUse } from '@/api/skill-use-contract'

/** Match the approved resources against the server's admission receipt.
 * This says nothing about whether an answer was completed or accepted. */
export async function verifiedMethodReceipt(
  uses: MethodUse[],
  header: string | null,
) {
  if (!header || !/^[a-f0-9]{64}$/.test(header) || !globalThis.crypto?.subtle)
    return null
  // api.skills.usage.checksum uses sorted keys and compact UTF-8 JSON.
  const receipts = uses.map(({ files, implicit, pin }) => ({
    files:
      pin.provider === 'studio' ? ['cairvo-skill/1'] : [SKILL_ENTRY, ...files],
    implicit,
    pin: {
      digest: pin.digest,
      provider: pin.provider,
      skill_id: pin.skill_id,
      space_id: pin.space_id,
      version: pin.version,
      version_id: pin.version_id,
    },
  }))
  const bytes = new TextEncoder().encode(JSON.stringify({ receipts }))
  const computed = await crypto.subtle.digest(SKILL_DIGEST, bytes)
  const digest = Array.from(new Uint8Array(computed), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  return header === digest ? header : null
}

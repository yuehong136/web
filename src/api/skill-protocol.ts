export type SkillProtocol = 'multirag-assets-v1' | 'ragflow-skills-v1'

/** A deployment choice, never inferred from a failed request or response body. */
export function parseSkillProtocol(value: unknown): SkillProtocol {
  if (value === undefined || value === '' || value === 'multirag-assets-v1')
    return 'multirag-assets-v1'
  if (value === 'ragflow-skills-v1') return value
  throw new Error('Unsupported VITE_SKILLS_API_PROTOCOL')
}

// Vite replaces this flag at build time. Reject unsupported deployments before rendering routes.
parseSkillProtocol(import.meta.env?.VITE_SKILLS_API_PROTOCOL)
export const CORE_SKILLS =
  import.meta.env?.VITE_SKILLS_API_PROTOCOL === 'ragflow-skills-v1'

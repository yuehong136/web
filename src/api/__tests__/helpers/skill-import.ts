import type {
  ImportInput,
  ImportPreview,
  SkillReview,
} from '../../skill-import'

export const id = 'a'.repeat(32)
export const revision = 'b'.repeat(40)
export const digest = 'd'.repeat(64)
export const receipt = 'c'.repeat(64)
export const origin = {
  provider: 'github' as const,
  repository: 'owner/skills',
  revision,
}
export const input: ImportInput = {
  spec: { kind: 'github', version: '1.0.0', locator: origin.repository },
  files: [],
}
export const root = 'skills/lan'
export const review: SkillReview = {
  digest,
  receipt,
  conflict: false,
  name: 'lan',
  version: '1.0.0',
  description: 'Astrolabe palette',
  files: [{ path: 'SKILL.md', size: 4, sha256: digest }],
  excerpt: '<img src=x onerror=fail>',
  truncated: false,
  inspection: {
    ...origin,
    format: 1,
    root,
    decision: 'text',
    guidance: true,
    suggestible: false,
    license: null,
    license_file: null,
    author: null,
    declared_version: null,
    findings: [],
    dependencies: [],
  },
  related: [],
  difference: {
    previous: null,
    added: ['SKILL.md'],
    removed: [],
    changed: [],
    new_requirements: [],
    removed_requirements: [],
    new_findings: [],
    source_changed: false,
  },
}
export const preview: ImportPreview = {
  ...origin,
  selected: root,
  choices: [
    { path: root, files: 1, bytes: 4 },
    { path: 'skills/teal', files: 2, bytes: 15 },
  ],
  review,
}
export const operation = {
  operation_id: id,
  state: 'pending' as const,
  resource_id: null,
}
export const blocked: ImportPreview = {
  ...preview,
  review: {
    ...review,
    inspection: {
      ...review.inspection,
      guidance: false,
      decision: 'blocked',
      findings: [{ code: 'destructive', file: 'SKILL.md', level: 'block' }],
    },
  },
}

const publisher = {
  provider: 'clawhub' as const,
  repository: 'mustbesimo/cinematic-scroll',
  revision: null,
}
export const clawInput: ImportInput = {
  spec: {
    kind: 'clawhub',
    locator: '@mustbesimo/cinematic-scroll',
    version: '1.0.0',
  },
  files: [],
}
export const registry = {
  release: '3.1.1',
  published_at: 1797134498242,
  license: 'MIT-0',
  verified: true,
  clawscan: 'clean' as const,
  status: 'clean' as const,
  skillspector: 'clean' as const,
  warnings: ['install_mechanism' as const],
  checked_at: 1797134666735,
  reason: null,
  archive_sha256: 'e'.repeat(64),
  publisher_sha256: '7'.repeat(64),
  reported_sha256: '1'.repeat(64),
}
export const clawReview: SkillReview = {
  ...review,
  inspection: {
    ...review.inspection,
    ...publisher,
    registry,
    root: '.',
    decision: 'review',
    findings: [{ code: 'registry_warning', file: 'SKILL.md', level: 'review' }],
  },
}
export const clawPreview: ImportPreview = {
  ...publisher,
  review: clawReview,
  choices: [{ path: '.', files: 1, bytes: 4 }],
  selected: '.',
}
export const refused: ImportPreview = {
  ...publisher,
  review: null,
  selected: null,
  choices: [],
  rejected: {
    ...registry,
    reason: 'conflict',
    skillspector: 'suspicious',
    archive_sha256: null,
  },
}

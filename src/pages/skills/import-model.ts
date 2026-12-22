import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import type {
  ImportInput,
  ImportSource,
  ImportPreview,
} from '@/api/skill-import'
import type { importLabels } from '@/locales/en-US/skill-import'
import { normalizeSkillPath, uploadFields } from './skill-upload-package'

export type LabelKey = keyof typeof importLabels
export function useImports() {
  const { t } = useTranslation()
  return (key: LabelKey, opts?: Record<string, number | string>) =>
    t(
      'skills.imports.' +
        (key === 'fileCount' && opts?.n === 1 ? 'oneFile' : key),
      opts ?? {},
    )
}
export type Fields = {
  kind: ImportSource['kind']
  locator: string
  commit: string
  version: string
  files: File[]
}
export const defaults: Fields = {
  kind: 'github',
  locator: '',
  commit: '',
  version: '1.0.0',
  files: [],
}
const limit = 5 * 1024 * 1024
export function prepare(input: Fields): ImportInput {
  const { kind, files, version } = input
  if (!uploadFields.shape.version.safeParse(version).success)
    throw new APIError(422, 'INVALID_VERSION', 'Invalid version')
  const spec: ImportSource = { kind, version }
  if (kind === 'github') {
    const locator = input.locator.trim()
    const revision = input.commit.trim().toLowerCase()
    if (
      !locator ||
      locator.length > 768 ||
      /[?#@\\]/.test(locator) ||
      !/^(?:https:\/\/(?:github\.com|skills\.sh)\/)?[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+(?:\/.+)?\/?$/.test(
        locator,
      )
    )
      throw new APIError(422, 'INVALID_IMPORT_SOURCE', 'Invalid source')
    if (revision && !/^[a-f0-9]{40}$/.test(revision))
      throw new APIError(422, 'INVALID_COMMIT', 'Invalid commit')
    return {
      spec: { ...spec, locator, revision: revision || undefined },
      files: [],
    }
  }
  if (
    !files.length ||
    (kind !== 'directory' && files.length !== 1) ||
    (kind === 'markdown' && files[0].name !== 'SKILL.md') ||
    (kind === 'zip' && !files[0].name.toLowerCase().endsWith('.zip'))
  )
    throw new APIError(422, 'INVALID_PACKAGE', 'Missing file')
  if (
    files.length > 1000 ||
    files.reduce((sum, f) => sum + f.size, 0) > limit * 10 ||
    (kind !== 'zip' && files.some((f) => f.size > limit))
  )
    throw new APIError(413, 'PACKAGE_TOO_LARGE', 'Package exceeds limits')
  if (kind === 'directory') {
    const folder = files[0].webkitRelativePath?.split('/')[0]
    spec.paths = files.map((f) => {
      const path = f.webkitRelativePath || f.name
      if (folder && !path.startsWith(folder + '/'))
        throw new APIError(422, 'INVALID_PACKAGE', 'Invalid root')
      return normalizeSkillPath(folder ? path.slice(folder.length + 1) : path)
    })
    if (
      !spec.paths.some((x) => x === 'SKILL.md' || x.endsWith('/SKILL.md')) ||
      new Set(spec.paths).size !== files.length
    )
      throw new APIError(
        422,
        'INVALID_PACKAGE',
        'Choose a folder with SKILL.md',
      )
  }
  return { spec, files }
}
export type Receipt = { result: ImportPreview; input: ImportInput }
export function issue(error: unknown): LabelKey | undefined {
  if (!(error instanceof APIError)) return
  switch (error.code) {
    case 'INVALID_VERSION':
      return 'badVersion'
    case 'INVALID_COMMIT':
      return 'badCommit'
    case 'INVALID_IMPORT_SOURCE':
    case 'IMPORT_NOT_FOUND':
    case 'IMPORT_PATH_MISSING':
      return 'badSource'
    case 'IMPORT_SOURCE_UNAVAILABLE':
      return 'unavailable'
    case 'IMPORT_BLOCKED':
      return 'blocked'
    case 'IMPORT_REVISION_CHANGED':
    case 'IMPORT_CHANGED':
      return 'stale'
    case 'VERSION_CONFLICT':
      return 'conflict'
    case 'IMPORT_PRIVATE_FILE':
      return 'sensitive'
    case 'IMPORT_NO_SKILL':
    case 'INVALID_PACKAGE':
      return 'badFile'
    default:
      return error.status === 413 ? 'large' : undefined
  }
}

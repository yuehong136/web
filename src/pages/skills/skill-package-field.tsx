import { useTranslation } from 'react-i18next'
import { FileDropField } from '@/components/patterns/file-drop-field'

export type SkillPackageKind = 'zip' | 'directory' | 'markdown'

const MIB = 1024 * 1024
const ACCEPT = {
  zip: { 'application/zip': ['.zip'], 'application/x-zip': ['.zip'] },
  markdown: { 'text/markdown': ['.md'] },
  directory: undefined,
}

/** What the service takes; the core service has no rules of its own. */
const LIMITS = { files: 1000, file: 5 * MIB, total: 50 * MIB }

/** A skill from this computer, checked before anything is sent. */
export function SkillPackageField({
  kind,
  files,
  onChange,
  description,
  nested = false,
  unlimited = false,
  error,
  disabled,
}: {
  kind: SkillPackageKind
  files: File[]
  onChange: (files: File[]) => void
  description: string
  /** The folder may hold several skills, each in a folder of its own. */
  nested?: boolean
  unlimited?: boolean
  error?: string
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const folder = kind === 'directory'

  const check = (next: File[]) => {
    if (kind === 'zip') return undefined
    if (kind === 'markdown')
      return next[0].name === 'SKILL.md'
        ? undefined
        : t('skills.imports.wrongDocument')
    const depth = (file: File) => file.webkitRelativePath.split('/').length
    const found = next.some(
      (file) => file.name === 'SKILL.md' && (nested || depth(file) === 2),
    )
    if (!found) return t('skills.imports.noDocument')
    if (unlimited) return undefined
    if (next.length > LIMITS.files)
      return t('skills.imports.tooMany', { n: next.length })
    return next.reduce((sum, file) => sum + file.size, 0) > LIMITS.total
      ? t('skills.imports.tooLarge')
      : undefined
  }

  return (
    <FileDropField
      key={kind}
      label={t(
        folder ? 'skills.imports.pickFolder' : 'skills.imports.pickFile',
      )}
      folder={folder}
      files={files}
      onChange={onChange}
      accept={ACCEPT[kind]}
      maxSize={
        unlimited ? Infinity : kind === 'zip' ? LIMITS.total : LIMITS.file
      }
      description={description}
      check={check}
      error={error}
      disabled={disabled}
      note={
        folder ? (
          <details>
            <summary className="cursor-pointer rounded-radius-sm outline-hidden focus-visible:ring-2 focus-visible:ring-line-focus">
              {t('skills.previewPackage', { count: files.length })}
            </summary>
            <ul className="mt-space-xs max-h-48 overflow-auto">
              {files.slice(0, 100).map((file) => (
                <li key={file.webkitRelativePath} className="wrap-anywhere">
                  {file.webkitRelativePath}
                </li>
              ))}
            </ul>
          </details>
        ) : undefined
      }
    />
  )
}

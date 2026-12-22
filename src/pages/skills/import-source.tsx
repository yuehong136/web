import { exactBytes } from '@/components/skill-use/format'
import { useState, type RefObject } from 'react'
import {
  Archive,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  Folder,
  GitBranch,
  PackageSearch,
} from 'lucide-react'
import type { ImportPreview } from '@/api/skill-import'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useImports, type Fields } from './import-model'

const sampleRepository = 'anthropics/skills'
const sampleRelease = {
  publisher: 'mustbesimo',
  slug: 'cinematic-scroll',
  version: '3.1.1',
} as const
const modes = [
  ['github', GitBranch],
  ['clawhub', PackageSearch],
  ['zip', Archive],
  ['directory', Folder],
  ['markdown', FileText],
] as const

export function SourceFields({
  fields,
  change,
  focus,
  versionFocus,
}: {
  fields: Fields
  change: (value: Fields) => void
  focus: RefObject<HTMLInputElement | null>
  versionFocus: RefObject<HTMLInputElement | null>
}) {
  const tx = useImports()
  const { kind, locator, commit } = fields
  return (
    <div className="si-fields">
      <fieldset className="si-source" aria-label={tx('source')}>
        {modes.map(([value, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === kind}
            onClick={() => {
              if (kind !== value)
                change({
                  ...fields,
                  kind: value,
                  files: [],
                  ...(kind === 'clawhub' || value === 'clawhub'
                    ? { locator: '', commit: '', release: '' }
                    : {}),
                })
            }}
          >
            <Icon aria-hidden />
            {tx(value)}
          </button>
        ))}
      </fieldset>
      {kind === 'clawhub' ? (
        <>
          <div className="si-item">
            <Input
              label={tx('clawAddress')}
              value={locator}
              autoComplete="off"
              dir="ltr"
              maxLength={768}
              spellCheck={false}
              onChange={(e) =>
                change({ ...fields, locator: e.target.value, release: '' })
              }
              placeholder={`@${sampleRelease.publisher}/${sampleRelease.slug}`}
            />
            <p>{tx('clawHelp')}</p>
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={() => {
                change({
                  ...fields,
                  locator: `https://clawhub.ai/${sampleRelease.publisher}/skills/${sampleRelease.slug}`,
                  release: sampleRelease.version,
                })
                requestAnimationFrame(() => focus.current?.focus())
              }}
            >
              <BookOpen aria-hidden />
              {tx('clawExample')}
            </Button>
          </div>
          <div className="si-item">
            <Input
              ref={focus}
              label={tx('release')}
              value={fields.release}
              autoComplete="off"
              dir="ltr"
              spellCheck={false}
              maxLength={128}
              placeholder={tx('clawLatest')}
              onChange={(e) => change({ ...fields, release: e.target.value })}
            />
          </div>
        </>
      ) : kind === 'github' ? (
        <>
          <div className="si-item">
            <Input
              label={tx('repoLabel')}
              value={locator}
              autoComplete="off"
              dir="ltr"
              maxLength={768}
              spellCheck={false}
              onChange={(e) =>
                change({ ...fields, locator: e.target.value, commit: '' })
              }
              placeholder={sampleRepository}
            />
            <p>{tx('repoHelp')}</p>
            <Button
              variant="link"
              size="sm"
              type="button"
              onClick={() => {
                change({
                  ...fields,
                  locator:
                    'https://github.com/' +
                    sampleRepository +
                    '/tree/main/skills/brand-guidelines',
                  commit: 'c82f95bc9d46711013adb11f692bcd915f559ce0',
                })
                requestAnimationFrame(() => focus.current?.focus())
              }}
            >
              <BookOpen aria-hidden />
              {tx('example')}
            </Button>
          </div>
          <div className="si-item">
            <Input
              ref={focus}
              label={tx('commit')}
              value={commit}
              dir="ltr"
              maxLength={40}
              spellCheck={false}
              autoComplete="off"
              placeholder={tx('optional')}
              onChange={(e) => change({ ...fields, commit: e.target.value })}
            />
          </div>
        </>
      ) : (
        <div className="si-item">
          <Input
            key={kind}
            label={tx(kind)}
            type="file"
            accept={
              kind === 'zip' ? '.zip' : kind === 'markdown' ? '.md' : undefined
            }
            multiple={kind === 'directory'}
            {...(kind === 'directory'
              ? { webkitdirectory: '', directory: '' }
              : {})}
            onChange={(e) =>
              change({ ...fields, files: Array.from(e.target.files ?? []) })
            }
          />
          <p>{tx('fileHelp')}</p>
          {fields.files.length > 0 && (
            <output dir="auto">
              {fields.files.length === 1
                ? fields.files[0].name
                : tx('fileCount', { n: fields.files.length })}
            </output>
          )}
        </div>
      )}
      <div className="si-item">
        <Input
          ref={versionFocus}
          label={tx('version')}
          autoComplete="off"
          value={fields.version}
          maxLength={128}
          dir="ltr"
          onChange={(e) => change({ ...fields, version: e.target.value })}
        />
        <p>{tx('versionHint')}</p>
      </div>
    </div>
  )
}

export function Choices({
  preview,
  select,
}: {
  preview: ImportPreview
  select: (root: string) => void
}) {
  const tx = useImports()
  const [filter, setFilter] = useState('')
  const options = preview.choices.filter((c) =>
    c.path.toLowerCase().includes(filter.trim().toLowerCase()),
  )
  return (
    <section className="si-choices">
      <h3>
        {tx('choose')}
        <span>{preview.choices.length}</span>
      </h3>
      {preview.choices.length > 5 && (
        <Input
          aria-label={tx('filter')}
          placeholder={tx('filter')}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      {!options.length && <output>{tx('noPath')}</output>}
      {options.map((c) => (
        <button
          type="button"
          key={c.path}
          aria-current={c.path === preview.selected ? 'true' : undefined}
          onClick={() => select(c.path)}
        >
          <Folder aria-hidden />
          <span>
            <bdi>{c.path}</bdi>
            <small>
              {tx('fileCount', { n: c.files })} · {exactBytes(c.bytes)}
            </small>
          </span>
          {preview.selected === c.path ? (
            <Check aria-hidden />
          ) : (
            <ChevronRight aria-hidden />
          )}
        </button>
      ))}
    </section>
  )
}

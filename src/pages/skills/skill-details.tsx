import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import type { Skill, SkillVersion } from '@/api/skill-types'
import type { RenderTool } from '@/api/creative-renders'
import { ListTime } from '@/components/patterns/list-time'
import { formatBytes } from '@/lib/utils'
import { ImportRecord } from './import-record'

const RenderStatus = lazy(() =>
  import('./render-entry').then((m) => ({ default: m.RenderStatus })),
)

export interface SkillDetailsProps {
  skill: Skill
  version: SkillVersion
  /** Why nothing can be changed here. */
  note?: string
  /** The service keeps a record of where the files came from. */
  reviewed: boolean
  /** Set when the skill has scripts that may render. */
  pin?: RenderTool['pin']
}

/** Facts about the shown version that nobody needs while reading it. */
export function SkillDetails({
  skill,
  version,
  note,
  reviewed,
  pin,
}: SkillDetailsProps) {
  const { t } = useTranslation()
  const installed = version.state === 'installed'
  return (
    <div className="skill-details">
      {skill.description && <p>{skill.description}</p>}
      <dl>
        <dt>{t('skills.version')}</dt>
        <dd className="wrap-anywhere">{version.version}</dd>
        <dt>{t('common.status')}</dt>
        <dd>
          {t(
            !installed
              ? `skills.states.${version.state}`
              : version.id === skill.active_version_id
                ? 'skills.active'
                : 'skills.inactiveVersion',
          )}
        </dd>
        <dt>{t('skills.reader.index')}</dt>
        <dd>{t(`skills.states.${version.index_state}`)}</dd>
        <dt>{t('skills.files')}</dt>
        <dd
          title={t('skills.size', {
            count: version.file_count,
            bytes: version.total_size.toLocaleString(),
          })}
        >
          {t('skills.reader.files', {
            count: version.file_count,
            size: formatBytes(version.total_size, 1),
          })}
        </dd>
        <dt>{t('skills.reader.imported')}</dt>
        <dd>
          <ListTime value={version.create_time} />
        </dd>
        {skill.tags.length > 0 && (
          <>
            <dt>{t('skills.tags')}</dt>
            <dd className="wrap-anywhere">{skill.tags.join(' · ')}</dd>
          </>
        )}
      </dl>
      <p className="text-fg-muted">{note ?? t('skills.immutable')}</p>
      {installed && reviewed && (
        <section>
          <ImportRecord
            key={version.id}
            name={skill.name + ' · ' + version.version}
            space={skill.space_id}
            version={version.id}
            digest={version.content_digest}
          />
        </section>
      )}
      {pin && (
        <section>
          <h3>{t('skills.reader.render')}</h3>
          <Suspense fallback={<output>{t('skills.loading')}</output>}>
            <RenderStatus
              key={version.id}
              active={skill.active_version_id === version.id}
              pin={pin}
            />
          </Suspense>
        </section>
      )}
    </div>
  )
}

import { SkillDocument } from './skill-document'
import { lazy, Suspense, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { SkillFileTree } from './skill-file-tree'
import { skillsAPI } from '@/api/skills'
import {
  useSkillAction,
  useSkillCapabilities,
  useSkillDetail,
  useSkillFile,
  useSkillFiles,
  useSkillSpace,
} from '@/hooks/use-skill-request'
import { ConsolePageTemplate } from '@/components/page-templates'
import { PageHeader, PageLoadingState } from '@/components/patterns'
import { Button } from '@/components/ui/button'
import { SkillSelect } from './skill-select'
import {
  SkillDeleteDialog,
  SkillError,
  SkillOperations,
  saveSkillBlob,
  useSkillOperationRoute,
} from './skill-shared'

const RenderEntry = lazy(() =>
  import('./render-entry').then((m) => ({ default: m.RenderEntry })),
)
const ImportRecord = lazy(() =>
  import('./import-record').then((m) => ({ default: m.ImportRecord })),
)

function FilePreview({
  space,
  version,
  path,
}: {
  space: string
  version: string
  path: string
}) {
  const query = useSkillFile(space, version, path)
  return <SkillDocument path={path} blob={query.data} error={query.error} />
}

// A changed target or access check unmounts the confirmation. A version button
// has no uninstall callback, even when a background refetch removes the version.
function RemoveButton({
  label,
  title,
  disabled,
  destructive,
  pending,
  remove,
}: {
  label: string
  title: string
  disabled: boolean
  destructive?: boolean
  pending: boolean
  remove: (done: () => void) => void
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <Button
        variant={destructive ? 'destructive' : 'ghost'}
        disabled={disabled || pending}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <SkillDeleteDialog
        open={open && !disabled}
        title={title}
        pending={pending}
        onClose={close}
        onConfirm={() => {
          if (open && !disabled && !pending) remove(close)
        }}
      />
    </>
  )
}

export function SkillDetailPage() {
  const { spaceId = '', skillId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { t } = useTranslation()
  const [mobilePane, setMobilePane] = useState<'files' | 'preview'>('preview')
  const tracker = useSkillOperationRoute()
  const action = useSkillAction(tracker.accepted)
  const detail = useSkillDetail(spaceId, skillId)
  const space = useSkillSpace(spaceId)
  const capabilities = useSkillCapabilities()
  const skill = detail.error || space.error ? undefined : detail.data?.skill
  const versions = (skill && detail.data?.versions) || []
  const requestedVersion = params.get('version')
  const chosenVersion =
    requestedVersion ?? skill?.active_version_id ?? versions[0]?.id ?? ''
  const version = versions.find((item) => item.id === chosenVersion)
  const missing = requestedVersion !== null && !version
  const files = useSkillFiles(spaceId, version?.id || '')
  const file =
    params.get('file') ||
    files.data?.files.find((item) => item.path === 'SKILL.md')?.path ||
    files.data?.files[0]?.path ||
    ''
  const writable = Boolean(
    !missing &&
    !capabilities.error &&
    capabilities.data?.writable &&
    space.data?.backend_owner === capabilities.data?.backend &&
    space.data?.state === 'active' &&
    skill?.state === 'active',
  )
  const setSelection = (key: string, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.set(key, value)
        if (key === 'version') next.delete('file')
        return next
      },
      { replace: true },
    )
  return (
    <ConsolePageTemplate
      header={
        <PageHeader
          title={skill?.name || t('skills.title')}
          description={skill?.description}
          wrapActions
          actions={
            <>
              <Button variant="outline" asChild>
                <Link to={tracker.href(`/skills/${spaceId}`)}>
                  {t('skills.back')}
                </Link>
              </Button>
              {skill && (
                <RemoveButton
                  key={`${skill.id}-${skill.revision}-${writable}`}
                  label={t('skills.uninstall')}
                  title={t('skills.confirmUninstall', { name: skill.name })}
                  destructive
                  disabled={!writable}
                  pending={action.isPending}
                  remove={(done) => {
                    const key = action.requestKey(
                      `uninstall/${skill.id}/${skill.revision}`,
                    )
                    action.mutate(
                      () => skillsAPI.uninstall(spaceId, [skill.id], key),
                      { onSuccess: done },
                    )
                  }}
                />
              )}
            </>
          }
        />
      }
    >
      <div className="flex flex-col gap-space-base p-space-lg">
        <SkillOperations tracker={tracker} />
        <SkillError
          error={
            detail.error || space.error || capabilities.error || action.error
          }
        />
        {detail.isLoading ? (
          <PageLoadingState title={t('skills.loading')} description="" />
        ) : (
          skill &&
          (missing ? (
            <div className="flex flex-col items-start gap-space-sm">
              <p role="alert" className="text-sm text-warning-fg">
                {t('skills.missingVersion')}
              </p>
              {versions.length > 0 && (
                <SkillSelect
                  label={t('skills.version')}
                  value="missing"
                  options={[
                    {
                      value: 'missing',
                      label: t('skills.unavailable'),
                      disabled: true,
                    },
                    ...versions.map((item) => ({
                      value: item.id,
                      label: item.version,
                    })),
                  ]}
                  onChange={(id) => setSelection('version', id)}
                />
              )}
            </div>
          ) : (
            <>
              <p className="text-sm text-fg-muted">{t('skills.immutable')}</p>
              {!writable && capabilities.data && (
                <p className="text-sm text-warning-fg">
                  {t(
                    capabilities.data?.writable === false
                      ? 'skills.readOnly'
                      : 'skills.ownerMismatch',
                  )}
                </p>
              )}
              <div className="flex flex-wrap items-end gap-space-sm">
                <SkillSelect
                  label={t('skills.version')}
                  value={chosenVersion}
                  options={versions.map((item) => ({
                    value: item.id,
                    label: `${item.version}${item.id === skill.active_version_id ? ` · ${t('skills.active')}` : ''}`,
                  }))}
                  onChange={(id) => setSelection('version', id)}
                />
                <Button
                  variant="outline"
                  disabled={
                    !writable ||
                    action.isPending ||
                    !version ||
                    version.state !== 'installed' ||
                    version.id === skill.active_version_id
                  }
                  onClick={() => {
                    if (!version) return
                    const key = action.requestKey(
                      `activate/${skillId}/${version.id}/${skill.revision}`,
                    )
                    action.mutate(() =>
                      skillsAPI.activate(
                        spaceId,
                        skillId,
                        version.id,
                        skill.revision,
                        key,
                      ),
                    )
                  }}
                >
                  {t('skills.setActive')}
                </Button>
                <Button
                  variant="outline"
                  disabled={
                    !writable ||
                    action.isPending ||
                    !skill.active_version_id ||
                    version?.id !== skill.active_version_id
                  }
                  onClick={() => {
                    const key = action.requestKey(
                      `activate/${skillId}/none/${skill.revision}`,
                    )
                    action.mutate(() =>
                      skillsAPI.activate(
                        spaceId,
                        skillId,
                        null,
                        skill.revision,
                        key,
                      ),
                    )
                  }}
                >
                  {t('skills.clearActive')}
                </Button>
                <Button
                  variant="outline"
                  disabled={
                    !version ||
                    version.state !== 'installed' ||
                    action.isPending
                  }
                  onClick={() => {
                    if (!version) return
                    action.mutate(async () =>
                      saveSkillBlob(
                        await skillsAPI.download(spaceId, version.id),
                        `${skill.name}-${version.version}.zip`,
                      ),
                    )
                  }}
                >
                  {t('skills.download')}
                </Button>
                {version && (
                  <RemoveButton
                    key={`${skill.id}-${skill.revision}-${version.id}-${version.state}-${writable}`}
                    label={t('skills.deleteVersion')}
                    title={t('skills.confirmVersion', {
                      name: skill.name,
                      version: version.version,
                    })}
                    disabled={
                      !writable || version.id === skill.active_version_id
                    }
                    pending={action.isPending}
                    remove={(done) => {
                      const key = action.requestKey(
                        `version/${skill.id}/${version.id}/${skill.revision}`,
                      )
                      action.mutate(
                        () => skillsAPI.deleteVersion(spaceId, version.id, key),
                        { onSuccess: done },
                      )
                    }}
                  />
                )}
              </div>
              {version && (
                <p className="text-sm">
                  {t(`skills.states.${version.state}`)} ·{' '}
                  {t(`skills.states.${version.index_state}`)} ·{' '}
                  {t('skills.size', {
                    count: version.file_count,
                    bytes: version.total_size.toLocaleString(),
                  })}
                </p>
              )}
              {version?.state === 'installed' &&
                capabilities.data?.reviewed_imports && (
                  <Suspense fallback={<output>{t('skills.loading')}</output>}>
                    <ImportRecord
                      key={version.id}
                      name={skill.name + ' · ' + version.version}
                      space={spaceId}
                      version={version.id}
                      digest={version.content_digest}
                    />
                  </Suspense>
                )}
              {version?.state === 'installed' &&
                capabilities.data?.reviewed_imports &&
                !capabilities.error &&
                space.data?.backend_owner === capabilities.data.backend &&
                !files.error &&
                files.data?.files.some((f) =>
                  f.path.startsWith('scripts/'),
                ) && (
                  <Suspense fallback={<output>{t('skills.loading')}</output>}>
                    <RenderEntry
                      key={version.id}
                      active={
                        skill.active_version_id === version.id &&
                        skill.state === 'active' &&
                        space.data?.state === 'active'
                      }
                      pin={{
                        provider: 'assets',
                        skill_id: skillId,
                        space_id: spaceId,
                        version_id: version.id,
                        version: version.version,
                        digest: version.content_digest,
                      }}
                    />
                  </Suspense>
                )}
              <SkillError error={files.error} />
              <div className="flex gap-space-sm md:hidden">
                <Button
                  variant={mobilePane === 'files' ? 'default' : 'outline'}
                  onClick={() => setMobilePane('files')}
                >
                  {t('skills.files')}
                </Button>
                <Button
                  variant={mobilePane === 'preview' ? 'default' : 'outline'}
                  onClick={() => setMobilePane('preview')}
                >
                  {t('skills.preview')}
                </Button>
              </div>
              <div className="grid min-h-0 gap-space-lg md:grid-cols-[minmax(180px,1fr)_minmax(0,3fr)]">
                <nav
                  aria-label={t('skills.files')}
                  className={`${mobilePane === 'files' ? '' : 'hidden'} min-w-0 overflow-auto md:block`}
                >
                  {files.isLoading ? (
                    <PageLoadingState
                      compact
                      title={t('skills.loading')}
                      description=""
                    />
                  ) : (
                    <SkillFileTree
                      files={files.data?.files || []}
                      selected={file}
                      onSelect={(path) => {
                        setSelection('file', path)
                        setMobilePane('preview')
                      }}
                    />
                  )}
                </nav>
                <section
                  className={`${mobilePane === 'preview' ? '' : 'hidden'} min-w-0 md:block`}
                >
                  <FilePreview
                    space={spaceId}
                    version={version?.id || ''}
                    path={file}
                  />
                </section>
              </div>
            </>
          ))
        )}
      </div>
    </ConsolePageTemplate>
  )
}

import { lazy, Suspense, useState, type ReactNode } from 'react'
import { CircleCheck, CircleOff, Download, Info, Trash2 } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { skillsAPI } from '@/api/skills'
import type { SkillVersion } from '@/api/skill-types'
import {
  useSkillAction,
  useSkillCapabilities,
  useSkillDetail,
  useSkillFile,
  useSkillFiles,
  useSkillSpace,
} from '@/hooks/use-skill-request'
import { useIsTight } from '@/hooks/use-media-query'
import { DetailTemplate } from '@/components/page-templates'
import {
  PageEmptyState,
  PageErrorState,
  PageLoadingState,
} from '@/components/patterns'
import { StatusDot, type StatusDotTone } from '@/components/patterns/status-dot'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import type { SkillDetailsProps } from './skill-details'
import {
  SkillNotice,
  SkillReader,
  VersionItems,
  VersionPicker,
} from './skill-reader'
import {
  SkillDeleteDialog,
  SkillError,
  SkillErrorState,
  SkillOperations,
  saveSkillBlob,
  useSkillOperationRoute,
} from './skill-shared'

const RenderAction = lazy(() =>
  import('./render-entry').then((m) => ({ default: m.RenderAction })),
)
const RenderNotice = lazy(() =>
  import('./render-entry').then((m) => ({ default: m.RenderNotice })),
)
const SkillDetails = lazyPanel<SkillDetailsProps>(() =>
  import('./skill-details').then((m) => ({ default: m.SkillDetails })),
)

const STATE_TONES: Partial<Record<SkillVersion['state'], StatusDotTone>> = {
  staging: 'info',
  install_failed: 'error',
  delete_failed: 'error',
}

export function SkillDetailPage() {
  const { spaceId = '', skillId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { t } = useTranslation()
  const tight = useIsTight()
  const [details, setDetails] = useState(false)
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
  const installed = version?.state === 'installed'
  const active = !!version && version.id === skill?.active_version_id
  // Files of an unfinished upload cannot be read.
  const readable = installed ? version.id : ''
  const files = useSkillFiles(spaceId, readable)
  const path =
    params.get('file') ||
    files.data?.files.find((item) => item.path === 'SKILL.md')?.path ||
    files.data?.files[0]?.path ||
    ''
  const file = useSkillFile(spaceId, readable, path)
  const owned = space.data?.backend_owner === capabilities.data?.backend
  const writable = Boolean(
    !missing &&
    !capabilities.error &&
    capabilities.data?.writable &&
    owned &&
    space.data?.state === 'active' &&
    skill?.state === 'active',
  )
  const known = capabilities.data && space.data && skill
  const barrier =
    !known || writable
      ? undefined
      : !capabilities.data?.writable
        ? 'readOnly'
        : !owned
          ? 'otherService'
          : undefined
  // What a disabled action says for itself.
  const leaving = [skill?.state, space.data?.state].find(
    (item) => item && item !== 'active',
  )
  const locked = barrier
    ? t(`skills.reader.${barrier}`)
    : missing
      ? t('skills.missingVersion')
      : leaving && t(`skills.states.${leaving}`)
  const idle = writable && !action.isPending

  // Names what is about to be removed and the access it was asked for: when
  // either changes, the open question about it goes away.
  const uninstallTarget = `skill-${skill?.id}-${skill?.revision}`
  const versionTarget = `version-${skill?.id}-${skill?.revision}-${version?.id}-${version?.state}`
  const [asked, ask] = useState<{
    target: string
    opener: HTMLElement | null
  } | null>(null)
  const uninstalling = writable && asked?.target === uninstallTarget
  const deleting = writable && !active && asked?.target === versionTarget
  const close = () => ask(null)

  const confirmUninstall = () => {
    if (!skill || !uninstalling || action.isPending) return
    const key = action.requestKey(`uninstall/${skill.id}/${skill.revision}`)
    action.mutate(() => skillsAPI.uninstall(spaceId, [skill.id], key), {
      onSuccess: close,
    })
  }
  const confirmDeletion = () => {
    if (!skill || !version || !deleting || action.isPending) return
    const key = action.requestKey(
      `version/${skill.id}/${version.id}/${skill.revision}`,
    )
    action.mutate(() => skillsAPI.deleteVersion(spaceId, version.id, key), {
      onSuccess: close,
    })
  }
  const activate = (id: string | null) => {
    if (!skill) return
    const key = action.requestKey(
      `activate/${skillId}/${id ?? 'none'}/${skill.revision}`,
    )
    action.mutate(() =>
      skillsAPI.activate(spaceId, skillId, id, skill.revision, key),
    )
  }
  const download = () => {
    if (!skill || !version) return
    action.mutate(async () =>
      saveSkillBlob(
        await skillsAPI.download(spaceId, version.id),
        `${skill.name}-${version.version}.zip`,
      ),
    )
  }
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

  const state = !version
    ? ''
    : t(
        !installed
          ? `skills.states.${version.state}`
          : active
            ? 'skills.active'
            : 'skills.inactiveVersion',
      )
  const choice = {
    value: chosenVersion,
    options: versions.map((item) => ({
      value: item.id,
      label:
        item.id === skill?.active_version_id
          ? `${item.version} · ${t('skills.active')}`
          : item.state === 'installed'
            ? item.version
            : `${item.version} · ${t(`skills.states.${item.state}`)}`,
    })),
    onChange: (id: string) => setSelection('version', id),
  }
  const reviewed = Boolean(capabilities.data?.reviewed_imports)
  const render =
    skill &&
    installed &&
    reviewed &&
    owned &&
    !capabilities.error &&
    !files.error &&
    files.data?.files.some((item) => item.path.startsWith('scripts/'))
      ? {
          active:
            active &&
            skill.state === 'active' &&
            space.data?.state === 'active',
          pin: {
            provider: 'assets' as const,
            skill_id: skillId,
            space_id: spaceId,
            version_id: version.id,
            version: version.version,
            digest: version.content_digest,
          },
        }
      : undefined

  const failed = detail.error || space.error || files.error
  const retry = () => {
    for (const query of [detail, space, files])
      if (query.error) void query.refetch()
  }
  /** Fills the page while there is nothing to read: why, and the way out. */
  const blank = (): ReactNode => {
    if (failed)
      return (
        <SkillErrorState
          title={t('skills.reader.openFailed')}
          error={failed}
          onRetry={retry}
        />
      )
    if (installed) return null
    if (!version)
      return (
        <PageEmptyState
          role={missing ? 'alert' : undefined}
          title={t('skills.reader.nothing')}
          description={t(
            missing ? 'skills.missingVersion' : 'skills.reader.noVersions',
          )}
          action={
            missing &&
            versions.length > 0 && (
              <VersionPicker {...choice} label={t('skills.reader.choose')} />
            )
          }
        />
      )
    if (version.state !== 'install_failed')
      return (
        <PageEmptyState
          title={state}
          description={
            version.state === 'staging' && t('skills.reader.staging')
          }
        />
      )
    return (
      <PageErrorState
        role="alert"
        title={state}
        description={t('skills.reader.notInstalled')}
        action={
          <Button
            variant="outline"
            disabled={!idle}
            onClick={(event) =>
              ask({ target: versionTarget, opener: event.currentTarget })
            }
          >
            {t('skills.deleteVersion')}
          </Button>
        }
      />
    )
  }

  /** One line above the text, only while something stands in the way. */
  const problem = (): ReactNode => {
    if (!skill || !version) return null
    if (!skill.active_version_id)
      return (
        <SkillNotice
          action={
            writable && (
              <Button
                size="sm"
                loading={action.isPending}
                onClick={() => activate(version.id)}
              >
                {t('skills.setActive')}
              </Button>
            )
          }
        >
          {t('skills.reader.noActive')}
        </SkillNotice>
      )
    if (active && version.index_state === 'failed')
      return (
        <SkillNotice
          action={
            writable && (
              <Button
                size="sm"
                variant="outline"
                loading={action.isPending}
                onClick={() => {
                  const key = action.requestKey(`reindex/${spaceId}`)
                  action.mutate(() => skillsAPI.reindex(spaceId, key))
                }}
              >
                {t('skills.reindex')}
              </Button>
            )
          }
        >
          {t('skills.reader.indexFailed')}
        </SkillNotice>
      )
    return render ? (
      <Suspense fallback={null}>
        <RenderNotice key={render.pin.version_id} {...render} />
      </Suspense>
    ) : null
  }

  // Elsewhere it is the page's main action, or the answer to its problem.
  const offerActivation = installed && !active && !!skill?.active_version_id
  const error = capabilities.error || action.error

  return (
    <DetailTemplate
      title={skill?.name || t('skills.reader.title')}
      crumbs={[
        { label: t('skills.title'), to: tracker.href('/skills') },
        ...(space.data
          ? [{ label: space.data.name, to: tracker.href(`/skills/${spaceId}`) }]
          : []),
      ]}
      back={{ label: t('skills.back'), to: tracker.href(`/skills/${spaceId}`) }}
      subline={skill?.description || undefined}
      status={
        version ? (
          <span className="flex min-w-0 items-center gap-space-xs">
            {/* The picker is in the menu on phones. */}
            <span className="truncate text-fg-muted md:hidden">
              {version.version}
            </span>
            <StatusDot
              tone={
                active ? 'success' : (STATE_TONES[version.state] ?? 'neutral')
              }
              label={state}
            />
          </span>
        ) : null
      }
      state={detail.isLoading ? 'loading' : 'content'}
      loadingState={
        <PageLoadingState title={t('skills.loading')} description="" />
      }
      bodyScroll="none"
      actions={
        skill && [
          version && {
            key: 'version',
            label: t('skills.version'),
            control: <VersionPicker {...choice} label={version.version} />,
            menu: <VersionItems {...choice} />,
          },
          version && {
            key: 'details',
            label: t('skills.reader.details'),
            icon: <Info aria-hidden="true" />,
            iconOnly: tight,
            variant: 'ghost',
            pressed: details,
            onIntent: () => void SkillDetails.preload(),
            onSelect: () => setDetails(!details),
          },
          installed && {
            key: 'download',
            label: t('skills.download'),
            icon: <Download aria-hidden="true" />,
            more: true,
            disabled: action.isPending,
            onSelect: download,
          },
          active && {
            key: 'clear',
            label: t('skills.clearActive'),
            icon: <CircleOff aria-hidden="true" />,
            more: true,
            disabled: !idle,
            hint: locked,
            onSelect: () => activate(null),
          },
          version &&
            !active &&
            !(offerActivation && writable) && {
              key: 'activate-menu',
              label: t('skills.setActive'),
              icon: <CircleCheck aria-hidden="true" />,
              more: true,
              disabled: !idle || !installed,
              hint:
                locked ??
                (installed ? undefined : t('skills.reader.afterInstall')),
              onSelect: () => activate(version.id),
            },
          version && {
            key: 'delete-version',
            label: t('skills.deleteVersion'),
            icon: <Trash2 aria-hidden="true" />,
            more: true,
            danger: true,
            disabled: !idle || active,
            hint:
              locked ?? (active ? t('skills.reader.keepActive') : undefined),
            onSelect: (opener) => ask({ target: versionTarget, opener }),
          },
          {
            key: 'uninstall',
            label: t('skills.uninstall'),
            icon: <Trash2 aria-hidden="true" />,
            more: true,
            danger: true,
            disabled: !idle,
            hint: locked,
            onSelect: (opener) => ask({ target: uninstallTarget, opener }),
          },
          render?.active && {
            key: 'render',
            label: t('skills.reader.render'),
            primary: true,
            control: (
              <Suspense fallback={null}>
                <RenderAction key={render.pin.version_id} {...render} />
              </Suspense>
            ),
          },
          offerActivation &&
            writable && {
              key: 'activate',
              label: t('skills.setActive'),
              primary: true,
              pending: action.isPending,
              onSelect: () => activate(version.id),
            },
        ]
      }
      inspector={{
        open: details && !!version,
        onOpenChange: setDetails,
        title: t('skills.reader.details'),
        scopeKey: skillId,
        content: skill && version && (
          <SkillDetails
            skill={skill}
            version={version}
            note={
              barrier &&
              t(
                barrier === 'readOnly'
                  ? 'skills.readOnly'
                  : 'skills.ownerMismatch',
              )
            }
            reviewed={reviewed}
            pin={render?.pin}
          />
        ),
      }}
    >
      {tracker.ids.length > 0 && (
        <div className="scroll-area max-h-1/2 shrink-0 overflow-y-auto border-b border-line-subtle p-space-base">
          <SkillOperations tracker={tracker} />
        </div>
      )}
      {!!error && (
        <div className="shrink-0 px-space-md py-space-sm">
          <SkillError error={error} />
        </div>
      )}
      {blank() ?? (
        <>
          {problem()}
          <SkillReader
            files={files.data?.files ?? []}
            loading={files.isLoading}
            path={path}
            blob={file.data}
            error={file.error}
            onRetry={() => void file.refetch()}
            onSelect={(next) => setSelection('file', next)}
          />
        </>
      )}
      {skill && (
        <>
          <SkillDeleteDialog
            key={uninstallTarget}
            open={uninstalling}
            title={t('skills.confirmUninstall', { name: skill.name })}
            pending={action.isPending}
            returnFocus={asked?.opener}
            onClose={close}
            onConfirm={confirmUninstall}
          />
          {version && (
            <SkillDeleteDialog
              key={versionTarget}
              open={deleting}
              title={t('skills.confirmVersion', {
                name: skill.name,
                version: version.version,
              })}
              pending={action.isPending}
              returnFocus={asked?.opener}
              onClose={close}
              onConfirm={confirmDeletion}
            />
          )}
        </>
      )}
    </DetailTemplate>
  )
}

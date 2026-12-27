import { useState } from 'react'
import { CircleOff, RefreshCw, Trash2 } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { DetailTemplate } from '@/components/page-templates'
import { PageLoadingState } from '@/components/patterns'
import {
  useCoreSpace,
  useCoreChildren,
  useCoreTree,
  useCoreFile,
  useCoreAction,
} from '@/hooks/use-skill-core-request'
import { coreVersions } from '@/api/skill-core-types'
import { skillCoreAPI } from '@/api/skill-core'
import { APIError } from '@/api/client'
import {
  SkillNotice,
  SkillReader,
  VersionItems,
  VersionPicker,
} from '../skill-reader'
import { SkillDeleteDialog, SkillError, SkillErrorState } from '../skill-shared'

export function CoreDetailPage() {
  const { spaceId = '', skillId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const space = useCoreSpace(spaceId)
  const siblings = useCoreChildren(space.data?.folder_id || '')
  const skill = siblings.data?.find((item) => item.id === skillId)
  const children = useCoreChildren(skillId)
  const versions = coreVersions(children.data || [])
  const requested = params.get('version')
  const selected = children.data?.find(
    (item) => item.id === requested && item.type === 'folder',
  )
  const current = selected || versions[0]
  const tree = useCoreTree(children.data ? current?.id || skillId : '')
  const file =
    tree.data?.find((item) => item.path === params.get('file')) ||
    tree.data?.find((item) => item.path === 'SKILL.md') ||
    tree.data?.[0]
  const content = useCoreFile(file?.id || '')
  const action = useCoreAction()
  // What the question on screen is about. The list behind it can change while
  // it is open; what is deleted cannot.
  const [removal, setRemoval] = useState<{
    id: string
    name?: string
    version?: string
    opener: HTMLElement | null
  } | null>(null)
  const [indexState, setIndexState] = useState<'ready' | 'removed' | null>(null)
  const change = (key: string, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.set(key, value)
        if (key === 'version') next.delete('file')
        return next
      },
      { replace: true },
    )
  const writable = space.data?.status === 'active'
  const idle = writable && !action.isPending
  const choice = {
    value: current?.id || skillId,
    options: [
      ...(versions.length
        ? []
        : [{ value: skillId, label: t('skills.core.legacyVersion') }]),
      ...[
        ...versions,
        ...(children.data || []).filter(
          (item) =>
            item.type === 'folder' &&
            !versions.some((version) => version.id === item.id),
        ),
      ].map((item) => ({
        value: item.id,
        label:
          item === versions[0]
            ? `${item.name} · ${t('skills.core.default')}`
            : item.name,
      })),
    ],
    onChange: (id: string) => change('version', id),
  }
  const versionName = current?.name ?? t('skills.core.legacyVersion')
  const reindex = () =>
    action.mutate(async () => {
      const result = await skillCoreAPI.reindex(spaceId)
      if (result.failed_count)
        throw new APIError(200, 'CORE_INDEX_PARTIAL', 'Index incomplete')
      setIndexState('ready')
    })
  const removeIndex = () => {
    if (skill)
      action.mutate(async () => {
        await skillCoreAPI.deleteIndex(spaceId, skill.name)
        setIndexState('removed')
      })
  }
  const failed = space.error || siblings.error || children.error || tree.error
  return (
    <DetailTemplate
      title={skill?.name || t('skills.reader.title')}
      crumbs={[
        { label: t('skills.title'), to: '/skills' },
        ...(space.data
          ? [{ label: space.data.name, to: `/skills/${spaceId}` }]
          : []),
      ]}
      back={{ label: t('skills.back'), to: `/skills/${spaceId}` }}
      status={
        current && current.id === versions[0]?.id ? (
          <span className="truncate text-xs text-fg-muted">
            {t('skills.core.defaultVersion', { version: current.name })}
          </span>
        ) : null
      }
      state={children.isLoading ? 'loading' : 'content'}
      loadingState={
        <PageLoadingState title={t('skills.loading')} description="" />
      }
      bodyScroll="none"
      actions={[
        {
          key: 'version',
          label: t('skills.version'),
          control: <VersionPicker {...choice} label={versionName} />,
          menu: <VersionItems {...choice} />,
        },
        {
          key: 'reindex',
          label: t('skills.reindex'),
          icon: <RefreshCw aria-hidden="true" />,
          more: true,
          disabled: !idle,
          onSelect: reindex,
        },
        {
          key: 'remove-index',
          label: t('skills.core.removeIndex'),
          icon: <CircleOff aria-hidden="true" />,
          more: true,
          disabled: !skill || !idle,
          onSelect: removeIndex,
        },
        current && {
          key: 'delete-version',
          label: t('skills.deleteVersion'),
          icon: <Trash2 aria-hidden="true" />,
          more: true,
          danger: true,
          disabled: !idle,
          onSelect: (opener: HTMLElement | null) =>
            setRemoval({
              id: current.id,
              name: skill?.name,
              version: current.name,
              opener,
            }),
        },
        {
          key: 'uninstall',
          label: t('skills.uninstall'),
          icon: <Trash2 aria-hidden="true" />,
          more: true,
          danger: true,
          disabled: !skill || !idle,
          onSelect: (opener: HTMLElement | null) =>
            setRemoval({ id: skillId, name: skill?.name, opener }),
        },
      ]}
    >
      {!!action.error && (
        <div className="shrink-0 px-space-md py-space-sm">
          <SkillError error={action.error} />
        </div>
      )}
      {indexState && (
        <SkillNotice tone="info">
          {t(
            indexState === 'ready'
              ? 'skills.core.indexReady'
              : 'skills.core.indexRemoved',
          )}
        </SkillNotice>
      )}
      {failed ? (
        <SkillErrorState
          title={t('skills.reader.openFailed')}
          error={failed}
          onRetry={() => {
            for (const query of [space, siblings, children, tree])
              if (query.error) void query.refetch()
          }}
        />
      ) : (
        <SkillReader
          files={tree.data || []}
          loading={tree.isLoading}
          path={file?.path || ''}
          blob={content.data}
          error={content.error}
          onRetry={() => void content.refetch()}
          onSelect={(path) => change('file', path)}
        />
      )}
      <SkillDeleteDialog
        open={!!removal}
        title={
          removal?.name &&
          t(
            removal.version
              ? 'skills.confirmVersion'
              : 'skills.confirmUninstall',
            { name: removal.name, version: removal.version },
          )
        }
        pending={action.isPending}
        returnFocus={removal?.opener}
        onClose={() => setRemoval(null)}
        onConfirm={() => {
          if (!removal) return
          action.mutate(
            async () => {
              const result = await skillCoreAPI.removeFiles([removal.id])
              if (
                result !== true &&
                (result.errors.length || result.success_count < 1)
              )
                throw new APIError(
                  200,
                  'CORE_DELETE_PARTIAL',
                  'Delete incomplete',
                )
            },
            {
              onSuccess: () => {
                if (!removal.version) navigate(`/skills/${spaceId}`)
                else {
                  setRemoval(null)
                  setParams(new URLSearchParams(), { replace: true })
                  setIndexState(null)
                }
              },
            },
          )
        }}
      />
    </DetailTemplate>
  )
}

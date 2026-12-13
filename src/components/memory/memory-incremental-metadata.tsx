import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Alert } from '@/components/ui/alert'
import type {
  MemoryDiscoveryCounts,
  MemoryDiscoveryProfile,
} from '@/types/memory-incremental'

export function MemoryDiscoveryCountsView({
  value,
  snapshot = false,
}: {
  value: MemoryDiscoveryCounts
  snapshot?: boolean
}) {
  const { t } = useTranslation()
  return (
    <details className="@container/scope min-w-0 space-y-space-sm">
      <summary className="cursor-pointer rounded-radius-sm text-xs font-medium text-fg-muted focus-ring hover:text-fg">
        {t(
          snapshot
            ? 'memory.incremental.snapshotCounts'
            : 'memory.incremental.currentCounts',
        )}
      </summary>
      <dl className="grid grid-cols-2 gap-space-sm text-sm @lg/scope:grid-cols-4 @3xl/scope:grid-cols-7">
        {(
          [
            'active',
            'covered',
            'inflight',
            'blocked',
            'eligible',
            'selected_primary',
            'context',
          ] as const
        ).map((key) => (
          <div key={key} className="flex flex-col justify-between gap-space-xs">
            <dt className="text-xs text-fg-muted">
              {t(`memory.incremental.counts.${key}`)}
            </dt>
            <dd
              className={cn(
                'text-base font-semibold tabular-nums',
                key === 'blocked' && value[key] > 0 && 'text-warning-fg',
                key === 'selected_primary' && 'text-ai-fg',
              )}
            >
              {value[key]}
            </dd>
          </div>
        ))}
      </dl>
      {value.selected_fragments !== undefined && (
        <p className="text-sm">
          <span className="text-fg-muted">
            {t('memory.segments.selectedFragments')}:{' '}
          </span>
          {value.selected_fragments}
        </p>
      )}
      <p className="text-xs text-fg-muted">
        {t(
          snapshot
            ? 'memory.incremental.snapshotHint'
            : 'memory.incremental.registeredOnly',
        )}
      </p>
    </details>
  )
}

export function MemoryDiscoveryProfileView({
  profile,
  fingerprint,
}: {
  profile: MemoryDiscoveryProfile
  fingerprint: string
}) {
  const { t } = useTranslation()
  return (
    <details className="rounded-radius-lg border border-line p-space-base text-xs">
      <summary className="cursor-pointer font-medium">
        {t('memory.incremental.profile')}
      </summary>
      <p className="my-space-sm text-fg-muted">
        {t('memory.incremental.profileHint')}
      </p>
      <dl className="grid gap-space-sm md:grid-cols-2">
        <dt>{t('memory.incremental.profileIdentity')}</dt>
        <dd className="font-mono break-all">{fingerprint}</dd>
        <dt>{t('memory.segments.mode')}</dt>
        <dd>
          {t(
            profile.segmentation
              ? 'memory.segments.segmentedMode'
              : 'memory.segments.wholeMode',
          )}
        </dd>
        {profile.segmentation && (
          <>
            <dt>{t('memory.segments.fragmentBudget')}</dt>
            <dd>{profile.segmentation.fragment_token_limit}</dd>
            <dt>{t('memory.segments.maxParts')}</dt>
            <dd>{profile.segmentation.max_parts_per_source}</dd>
            <dt>{t('memory.segments.splitter')}</dt>
            <dd>{profile.segmentation.splitter_version}</dd>
          </>
        )}
        <dt>{t('memory.dreaming.policy')}</dt>
        <dd>{t(`memory.dreaming.policies.${profile.policy}`)}</dd>
        <dt>{t('memory.incremental.model')}</dt>
        <dd className="break-all">{profile.model_reference}</dd>
        <dt>{t('memory.incremental.strategy')}</dt>
        <dd className="font-mono break-all">{profile.strategy_sha256}</dd>
        <dt>{t('memory.incremental.config')}</dt>
        <dd className="font-mono break-all">{profile.config_reference}</dd>
        {(['user_id', 'agent_id', 'session_id'] as const).map((key) => (
          <div key={key} className="contents">
            <dt>
              {t(
                `memory.incremental.scopeFields.${key === 'user_id' ? 'user' : key === 'agent_id' ? 'agent' : 'session'}`,
              )}
            </dt>
            <dd className="font-mono break-all whitespace-pre-wrap">
              {profile.scope[key] === null
                ? t('memory.incremental.allValues')
                : profile.scope[key] === ''
                  ? t('memory.incremental.emptyExact')
                  : profile.scope[key]}
            </dd>
          </div>
        ))}
        <dt>{t('memory.incremental.inputBudget')}</dt>
        <dd>{profile.input_budget_tokens}</dd>
        <dt>{t('memory.incremental.outputBudget')}</dt>
        <dd>{profile.output_budget_tokens}</dd>
        <dt>{t('memory.incremental.contextEntries')}</dt>
        <dd className="font-mono break-all">
          {profile.entries
            .map((entry) => `${entry.entry_id} (${entry.revision})`)
            .join(', ') || t('memory.incremental.none')}
        </dd>
      </dl>
    </details>
  )
}

export function MemoryIncrementalBoundaries({
  hasMore,
  tokenFit = 'not_checked',
  targetBound = false,
}: {
  hasMore: boolean
  tokenFit?: 'not_checked' | 'checked_at_preview'
  targetBound?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-space-sm">
      <Alert variant="warning" className="text-sm leading-relaxed">
        {t(
          tokenFit === 'checked_at_preview'
            ? 'memory.segments.previewBoundary'
            : targetBound
              ? 'memory.targets.boundPreview'
              : 'memory.incremental.tokenFit',
        )}
      </Alert>
      {hasMore && (
        <Alert variant="info">{t('memory.incremental.hasMore')}</Alert>
      )}
    </div>
  )
}

export function MemoryIncrementalSaveBoundary({
  tokenFit,
  targetBound = false,
}: {
  tokenFit: 'not_checked' | 'checked_at_preview'
  targetBound?: boolean
}) {
  const { t } = useTranslation()
  return (
    <p className="text-xs text-fg-muted">
      {t(
        tokenFit === 'checked_at_preview'
          ? 'memory.segments.createBoundary'
          : targetBound
            ? 'memory.targets.boundSave'
            : 'memory.incremental.createBoundary',
      )}
    </p>
  )
}

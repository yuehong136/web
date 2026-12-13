import {
  ArrowRight,
  Box,
  Check,
  Link2,
  Minus,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'
import type { Changes, SettingChange } from './compare'

const kinds = {
  added: { Icon: Plus, tone: 'text-success-fg' },
  removed: { Icon: Minus, tone: 'text-danger-fg' },
  changed: { Icon: SlidersHorizontal, tone: 'text-accent-fg' },
}

function Row({
  kind,
  children,
}: {
  kind: keyof typeof kinds
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { Icon, tone } = kinds[kind]
  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-space-base py-space-sm text-sm">
      <span
        className={cn(
          'flex items-center gap-space-xs text-xs font-medium',
          tone,
        )}
      >
        <Icon aria-hidden className="size-icon-xs" />
        {t(`agent.delivery.checkpoint.${kind}`)}
      </span>
      <div className="min-w-0 wrap-anywhere">{children}</div>
    </li>
  )
}

function Fields({ fields }: { fields: SettingChange[] }) {
  const { t } = useTranslation()
  return (
    <div className="mt-space-2xs flex flex-wrap gap-x-space-base gap-y-space-xs text-xs leading-relaxed text-fg-muted tabular-nums">
      {fields.map(({ field, before, after }) => (
        <span key={field}>
          {t(`agent.delivery.checkpoint.fields.${field}`)}
          {before != null && after != null && (
            <>
              {' '}
              <span className="text-fg-subtle">{before}</span> →{' '}
              <span className="font-medium text-fg">{after}</span>
            </>
          )}
        </span>
      ))}
    </div>
  )
}

const arrow = (
  <ArrowRight
    aria-hidden
    className="mx-space-xs inline size-icon-sm text-fg-subtle"
  />
)

export function VersionChanges({ data }: { data: Changes }) {
  const { t } = useTranslation()
  const {
    changed,
    added,
    removed,
    connected,
    disconnected,
    rerouted,
    variables,
  } = data
  const nodes = changed.length + added.length + removed.length
  const links = connected.length + disconnected.length + rerouted.length
  return (
    <div className="space-y-space-md">
      {!nodes && !links && !variables && (
        <output className="flex items-center gap-space-sm rounded-radius-lg bg-sunken p-space-md text-sm text-fg-muted">
          <Check
            aria-hidden
            className="size-icon-sm shrink-0 text-success-fg"
          />
          {t('agent.delivery.checkpoint.noChanges')}
        </output>
      )}
      {nodes > 0 && (
        <section>
          <h4 className="flex items-center gap-space-xs text-sm font-medium">
            <Box aria-hidden className="size-icon-sm text-fg-muted" />
            {t('agent.delivery.checkpoint.nodes')}
            <span className="text-xs text-fg-muted">{nodes}</span>
          </h4>
          <ul className="mt-space-xs divide-y divide-line-subtle">
            {added.map((name, i) => (
              <Row key={i} kind="added">
                {name}
              </Row>
            ))}
            {removed.map((name, i) => (
              <Row key={i} kind="removed">
                {name}
              </Row>
            ))}
            {changed.map(({ name, previousName, fields }, i) => (
              <Row key={i} kind="changed">
                {previousName && (
                  <>
                    <span className="text-fg-muted">{previousName}</span>
                    {arrow}
                  </>
                )}
                {name}
                <Fields fields={fields} />
              </Row>
            ))}
          </ul>
        </section>
      )}
      {links > 0 && (
        <section>
          <h4 className="flex items-center gap-space-xs text-sm font-medium">
            <Link2 aria-hidden className="size-icon-sm text-fg-muted" />
            {t('agent.delivery.checkpoint.connections')}
            <span className="text-xs text-fg-muted">{links}</span>
          </h4>
          <ul className="mt-space-xs divide-y divide-line-subtle">
            {connected.map(({ source, target }, i) => (
              <Row key={i} kind="added">
                {source}
                {arrow}
                {target}
              </Row>
            ))}
            {rerouted.map(({ source, target }, i) => (
              <Row key={i} kind="changed">
                {source}
                {arrow}
                {target}
                <span className="ms-space-sm text-xs text-fg-muted">
                  {t('agent.delivery.checkpoint.fields.ports')}
                </span>
              </Row>
            ))}
            {disconnected.map(({ source, target }, i) => (
              <Row key={i} kind="removed">
                {source}
                {arrow}
                {target}
              </Row>
            ))}
          </ul>
        </section>
      )}
      {variables && (
        <ul>
          <Row kind="changed">{t('agent.delivery.checkpoint.variables')}</Row>
        </ul>
      )}
      <p className="text-xs leading-relaxed text-fg-muted">
        {t('agent.delivery.checkpoint.privacy')}
      </p>
    </div>
  )
}

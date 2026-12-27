import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import {
  ResourceCard,
  ResourceRow,
  type CollectionView,
  type ResourceItemProps,
} from '@/components/patterns'
import { ResourceChip } from '@/components/patterns/resource-card'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { APIError } from '@/api/client-types'
import { useTemplateGroups } from '@/hooks/use-knowledge-compilation'
import { Feedback } from '@/pages/knowledge/compilation/common'
import type { CompilationGroupSummary } from '@/types/agent'

function DeleteGroup({
  group,
  close,
}: {
  group: CompilationGroupSummary
  close: () => void
}) {
  const { t } = useTranslation()
  const { remove } = useTemplateGroups(false)
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open && !remove.isPending) close()
      }}
      variant="destructive"
      pending={remove.isPending}
      title={t('knowledge.compilation.deleteGroup')}
      description={group.title}
      cancelLabel={t('common.cancel')}
      confirmLabel={t('common.delete')}
      onConfirm={() => remove.mutate(group.id, { onSuccess: close })}
    >
      {remove.error instanceof APIError &&
      remove.error.message.includes('Remove this template group') ? (
        <p role="alert" className="text-sm text-danger-fg">
          {t('agents.groupInUse')}
        </p>
      ) : (
        <Feedback error={remove.error} />
      )}
    </ConfirmDialog>
  )
}

/** A compilation group has no canvas, publishing state or run history. */
export function CompilationGroupItem({
  group,
  own,
  onOpen,
  view,
  meta,
}: {
  group: CompilationGroupSummary
  own?: boolean
  onOpen: () => void
  view: CollectionView
  meta: ReactNode
}) {
  const { t } = useTranslation()
  const [removing, setRemoving] = useState(false)
  const type = t('knowledge.compilation.group')
  const scope = t(
    group.scope === 'dataset'
      ? 'knowledge.compilation.dataset'
      : 'knowledge.compilation.file',
  )
  const props: ResourceItemProps = {
    name: group.title,
    description: group.description || t('agents.noDescription'),
    avatar: { seed: group.id, badge: 'knowledge' },
    status: (
      <span className="text-xs text-fg-muted">
        {t('agents.templateCount', { count: group.template_count })}
      </span>
    ),
    actions: own ? (
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('agents.removeGroup', { name: group.title })}
        onClick={() => setRemoving(true)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    ) : undefined,
    meta,
    onOpen,
  }
  return (
    <>
      {view === 'grid' ? (
        <ResourceCard
          {...props}
          eyebrow={type}
          chips={<ResourceChip>{scope}</ResourceChip>}
        />
      ) : (
        <ResourceRow
          {...props}
          activity={
            <span className="agent-type truncate text-xs text-fg-muted">
              {type}
            </span>
          }
          caption={
            <>
              <span className="truncate">
                {type} · {scope}
              </span>
              {meta}
            </>
          }
          meta={<div className="agent-edited">{meta}</div>}
        />
      )}
      {removing && (
        <DeleteGroup group={group} close={() => setRemoving(false)} />
      )}
    </>
  )
}

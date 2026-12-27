import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { compilationAPI } from '@/api/knowledge-compilation'
import { ROUTES } from '@/constants'
import { Checkbox } from '@/components/ui/checkbox'
import {
  assignedGroups,
  compilationKeys,
} from '@/hooks/use-knowledge-compilation'
import { useSharedModelOwner } from '@/hooks/model-owner'
import type { KnowledgeSettingsFormData } from '@/types/knowledge-form'
import { Feedback } from '../compilation/common'

export function DefaultTemplates({ datasetId }: { datasetId: string }) {
  const { t } = useTranslation()
  const form = useFormContext<KnowledgeSettingsFormData>()
  const shared = useSharedModelOwner()
  const selected = assignedGroups(
    useWatch({ control: form.control, name: 'parser_config' }),
  )
  const query = useQuery({
    queryKey: compilationKeys.groups(),
    queryFn: compilationAPI.groups,
    enabled: !shared,
    retry: false,
  })
  const groups = query.data?.groups ?? []
  const missing = selected.filter(
    (id) => !groups.some((group) => group.id === id),
  )
  if (shared) return null
  return (
    <fieldset className="grid min-w-0 gap-space-sm">
      <legend className="mb-space-xs text-sm font-medium">
        {t('knowledge.compilation.uploads')}
      </legend>
      <p className="text-xs text-fg-muted">
        {t('knowledge.compilation.uploadsNote')}
      </p>
      {query.isPending && t('knowledge.common.loading')}
      <Feedback error={query.error} retry={() => void query.refetch()} />
      {query.isSuccess &&
        groups.map((group) => {
          const checked = selected.includes(group.id)
          const taken = groups.some(
            (other) =>
              other.scope === group.scope && selected.includes(other.id),
          )
          return (
            <label
              key={group.id}
              className="flex min-w-0 items-start gap-space-xs text-sm"
            >
              <Checkbox
                className="mt-space-2xs"
                checked={checked}
                disabled={!checked && taken}
                aria-label={group.name}
                onCheckedChange={(on) =>
                  form.setValue(
                    'parser_config.compilation_template_group_id',
                    on === true
                      ? [...selected, group.id]
                      : selected.filter((id) => id !== group.id),
                    { shouldDirty: true },
                  )
                }
              />
              <span className="min-w-0 flex-1 break-words">{group.name}</span>
              <span className="text-xs text-fg-muted">
                {t(
                  group.scope === 'file'
                    ? 'knowledge.compilation.file'
                    : 'knowledge.compilation.dataset',
                )}
              </span>
            </label>
          )
        })}
      {query.isSuccess && missing.length > 0 && (
        <label className="flex gap-space-xs text-sm">
          <Checkbox
            checked
            onCheckedChange={() =>
              form.setValue(
                'parser_config.compilation_template_group_id',
                selected.filter((id) => !missing.includes(id)),
                { shouldDirty: true },
              )
            }
          />
          {t('knowledge.compilation.missingGroup')}
        </label>
      )}
      <Link
        target="_blank"
        rel="noopener noreferrer"
        className="w-fit text-sm text-accent-fg underline focus-ring"
        to={
          ROUTES.KNOWLEDGE +
          '/' +
          encodeURIComponent(datasetId) +
          '/compilation'
        }
      >
        {t('knowledge.compilation.manage')}
      </Link>
    </fieldset>
  )
}

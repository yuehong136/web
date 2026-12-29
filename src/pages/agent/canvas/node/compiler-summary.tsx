import { useTranslation } from 'react-i18next'
import { compilerSelection } from '../../constant/compiler'
import { useCompilerGroups } from '../../hooks/use-compiler-groups'
import { LabelCard } from './card'

export function CompilerSummary({ value }: { value: unknown }) {
  const { t } = useTranslation()
  const choice = compilerSelection(value)
  const { shared, sections, pending, failed } = useCompilerGroups(
    !!choice && choice !== 'invalid',
  )
  if (!choice) return null
  const matches = (entry: { field: string; id: string }) =>
    choice !== 'invalid' &&
    entry.field === choice.field &&
    entry.id === choice.id
  const section = sections.find((row) => row.options.some(matches))
  const item = section?.options.find(matches)
  const name = shared
    ? t('flow.compilerOwner')
    : choice === 'invalid'
      ? t('flow.compilerReselect')
      : (item?.label ??
        (pending
          ? t('common.loading')
          : failed
            ? t('flow.compilerLoadError')
            : t('flow.compilerMissing')))
  return (
    <LabelCard className="mt-space-xs">
      {section?.label ?? t('flow.compilerSource')}
      <div className="truncate text-fg" title={name}>
        {name}
      </div>
      {item?.field === 'compilation_template_id' && (
        <div className="truncate text-fg-muted" title={item.description}>
          {item.description}
        </div>
      )}
    </LabelCard>
  )
}

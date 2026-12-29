import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  supportsSemanticRechunk,
  type CompilationTemplate,
} from '@/api/knowledge-compilation'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

export function RechunkFields({
  template,
  update,
}: {
  template: CompilationTemplate
  update: (patch: Record<string, unknown>) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  if (!supportsSemanticRechunk(template.kind)) return null
  const enabled = template.config.rechunk === true
  const rules = template.config.rechunk_rules
  return (
    <div className="grid min-w-0 gap-space-sm rounded-radius-md border border-line bg-surface p-space-sm">
      <div className="flex items-start justify-between gap-space-md">
        <div className="grid min-w-0 gap-space-xs">
          <Label htmlFor={id}>
            {t('knowledge.compilation.semanticRechunk')}
          </Label>
          <p
            id={id + '-hint'}
            className="text-xs leading-relaxed text-fg-muted"
          >
            {t('knowledge.compilation.semanticRechunkHint')}
          </p>
        </div>
        <Switch
          id={id}
          checked={enabled}
          size="sm"
          aria-describedby={id + '-hint'}
          aria-controls={enabled ? id + '-rules' : undefined}
          onCheckedChange={(rechunk) => update({ rechunk })}
        />
      </div>
      {enabled && (
        <Label className="grid gap-space-xs" htmlFor={id + '-rules'}>
          {t('knowledge.compilation.rechunkRules')}
          <Textarea
            id={id + '-rules'}
            rows={6}
            className="resize-y leading-relaxed"
            value={typeof rules === 'string' ? rules : ''}
            onChange={(e) => update({ rechunk_rules: e.target.value })}
          />
        </Label>
      )}
    </div>
  )
}

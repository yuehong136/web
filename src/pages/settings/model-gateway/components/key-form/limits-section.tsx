import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { LimitDraft, QuotaDraft } from '../../form-model'
import { PREFIX } from '../../utils'
import { LimitFields, QuotaFields } from '../limit-fields'

interface LimitsSectionProps {
  limits: LimitDraft
  quota: QuotaDraft
  /** Starts open when the key already has a limit or quota. */
  defaultOpen: boolean
  disabled?: boolean
  onLimitsChange: (next: LimitDraft) => void
  onQuotaChange: (next: QuotaDraft) => void
}

/** Optional per-key rate limits and token quota, folded away by default. */
export function LimitsSection({
  limits,
  quota,
  defaultOpen,
  disabled,
  onLimitsChange,
  onQuotaChange,
}: LimitsSectionProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="rounded-radius-lg border border-line-subtle"
    >
      <CollapsibleTrigger className="flex w-full items-center gap-space-sm rounded-radius-lg px-space-md py-space-sm text-left outline-hidden hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-line-focus">
        <ChevronRight
          className={cn(
            'size-icon-sm text-fg-muted transition-transform motion-reduce:transition-none',
            open && 'rotate-90',
          )}
          aria-hidden="true"
        />
        <span className="text-sm font-medium text-fg">
          {t(`${PREFIX}.keyForm.limitsTitle`)}
        </span>
        <span className="text-xs text-fg-subtle">
          {t(`${PREFIX}.keyForm.limitsHint`)}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-space-md px-space-md pb-space-md">
        <LimitFields
          idPrefix="gateway-key-limit"
          value={limits}
          disabled={disabled}
          onChange={onLimitsChange}
        />
        <QuotaFields
          idPrefix="gateway-key"
          value={quota}
          disabled={disabled}
          onChange={onQuotaChange}
        />
        <p className="text-xs text-fg-subtle">
          {t(`${PREFIX}.keyForm.quotaHint`)}
        </p>
        <fieldset className="space-y-space-sm border-t border-line-subtle pt-space-md">
          <div className="grid gap-space-md sm:grid-cols-2">
            <div className="space-y-space-xs">
              <Label htmlFor="gateway-key-ipm">
                {t(`${PREFIX}.limits.ipm`)}
              </Label>
              <Input
                id="gateway-key-ipm"
                inputMode="numeric"
                value={limits.ipm ?? ''}
                disabled={disabled}
                placeholder={t(`${PREFIX}.limits.unlimited`)}
                onChange={(event) =>
                  onLimitsChange({ ...limits, ipm: event.target.value })
                }
              />
            </div>
            <div className="space-y-space-xs">
              <Label htmlFor="gateway-key-image-budget">
                {t(`${PREFIX}.keyForm.imageBudget`)}
              </Label>
              <Input
                id="gateway-key-image-budget"
                inputMode="decimal"
                value={quota.day.image_usd ?? ''}
                disabled={disabled}
                placeholder={t(`${PREFIX}.quota.tokensPlaceholder`)}
                onChange={(event) =>
                  onQuotaChange({
                    ...quota,
                    day: { ...quota.day, image_usd: event.target.value },
                  })
                }
              />
            </div>
          </div>
          <p className="text-xs text-fg-subtle">
            {t(`${PREFIX}.keyForm.imageLimitHint`)}
          </p>
        </fieldset>
      </CollapsibleContent>
    </Collapsible>
  )
}

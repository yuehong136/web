import { useTranslation } from 'react-i18next'
import { Check, ShieldCheck, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import type { MemoryCapabilities } from '@/types/memory-revisions'

const FEATURES = ['append', 'automatic_extraction', 'fifo'] as const

/** What this memory cannot do right now, for the line that says so. */
export function unavailableMemoryWrites(capabilities?: MemoryCapabilities) {
  const writes = capabilities?.writes
  return FEATURES.filter((feature) => !writes?.supported || !writes[feature])
}

/** That changes keep versions here, and which writes work, beside the title. */
export function MemoryManagedStatus({
  capabilities,
}: {
  capabilities?: MemoryCapabilities
}) {
  const { t } = useTranslation()
  const name = t('memory.writers.status')
  const missing = unavailableMemoryWrites(capabilities)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={name}
          title={name}
          className={missing.length ? 'text-warning-fg' : 'text-fg-subtle'}
        >
          {missing.length ? (
            <TriangleAlert aria-hidden="true" className="size-icon-sm" />
          ) : (
            <ShieldCheck aria-hidden="true" className="size-icon-sm" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={name}
        align="end"
        className="w-80 space-y-space-sm text-sm leading-relaxed"
      >
        <p>{t('memory.writers.managed')}</p>
        <ul className="space-y-space-xs text-xs">
          {FEATURES.map((feature) => {
            const works = !missing.includes(feature)
            const Icon = works ? Check : TriangleAlert
            return (
              <li key={feature} className="flex items-center gap-space-xs">
                <Icon
                  aria-hidden="true"
                  className={
                    works
                      ? 'size-icon-xs shrink-0 text-success-fg'
                      : 'size-icon-xs shrink-0 text-warning-fg'
                  }
                />
                <span>
                  {t(`memory.writers.${feature}`)}:{' '}
                  {t(
                    works
                      ? 'memory.writers.supported'
                      : 'memory.writers.unavailable',
                  )}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-fg-muted">
          {t('memory.writers.operationBoundary')}
        </p>
      </PopoverContent>
    </Popover>
  )
}

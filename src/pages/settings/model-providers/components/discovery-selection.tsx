import { useId, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { InstanceModelInput } from '@/api/llm-provider-types'
import { Button } from '@/components/ui/button'

type Selection = Map<string, InstanceModelInput>

interface Props {
  selected: ReadonlyMap<string, InstanceModelInput>
  pending: boolean
  changeSelection: (next: Selection) => void
}

/** Review the exact set that will be tested, including rows from other pages. */
export function DiscoverySelection({
  selected,
  pending,
  changeSelection,
}: Props) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  const open = expanded && selected.size > 0
  const label = t('settings.models.discovery.selected', {
    count: selected.size,
  })
  const remove = (name: string, button: HTMLButtonElement) => {
    const item = button.closest('li')
    const sibling = item?.nextElementSibling ?? item?.previousElementSibling
    const next = new Map(selected)
    next.delete(name)
    if (!next.size) setExpanded(false)
    const target = sibling?.querySelector('button') ?? toggle.current
    target?.focus()
    changeSelection(next)
  }
  return (
    <div className="flex min-w-0 flex-col gap-space-xs">
      <div className="flex flex-wrap items-center justify-between gap-space-xs">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          ref={toggle}
          aria-expanded={open}
          aria-controls={id}
          aria-disabled={!selected.size}
          onClick={() => selected.size && setExpanded(!open)}
        >
          <ChevronDown
            aria-hidden
            className={open ? 'size-icon-sm rotate-180' : 'size-icon-sm'}
          />
          <span aria-live="polite">{label}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending || !selected.size}
          onClick={() => {
            toggle.current?.focus()
            setExpanded(false)
            changeSelection(new Map())
          }}
        >
          {t('settings.models.discovery.clearSelection')}
        </Button>
      </div>
      <ul
        hidden={!open}
        id={id}
        aria-label={label}
        className="max-h-48 divide-y divide-line-subtle overflow-y-auto overscroll-contain rounded-lg bg-sunken px-space-sm"
      >
        {open &&
          [...selected.keys()].map((name) => (
            <li
              key={name}
              className="flex min-w-0 items-center justify-between gap-space-sm py-space-xs"
            >
              <bdi className="min-w-0 text-sm break-all">{name}</bdi>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="shrink-0 max-sm:size-10"
                disabled={pending}
                aria-label={t('settings.models.discovery.removeSelection', {
                  name,
                })}
                onClick={(event) => remove(name, event.currentTarget)}
              >
                <X aria-hidden className="size-icon-sm" />
              </Button>
            </li>
          ))}
      </ul>
      {!!selected.size && (
        <p className="text-xs text-fg-muted">
          {t('settings.models.connection.probe.scope')}
        </p>
      )}
    </div>
  )
}

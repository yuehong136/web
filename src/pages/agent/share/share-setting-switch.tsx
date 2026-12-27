import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

interface ShareSettingSwitchProps {
  id: string
  label: string
  /** Only where the label alone leaves a question open. */
  description?: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

export function ShareSettingSwitch({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: ShareSettingSwitchProps) {
  const hint = useId()
  return (
    <div className="share-option">
      <div className="min-w-0">
        <Label htmlFor={id} className="font-normal">
          {label}
        </Label>
        {description && (
          <p id={hint} className="share-hint">
            {description}
          </p>
        )}
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={label}
        aria-describedby={description ? hint : undefined}
      />
    </div>
  )
}

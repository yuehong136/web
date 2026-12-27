import { useTranslation } from 'react-i18next'
import type { Control } from 'react-hook-form'
import type { MemorySettingsValues } from '@/components/memory/memory-settings-form'
import { FormField } from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SettingField } from './setting-field'

/** Who may use the memory. Only its owner can change that. */
export function PermissionField({
  control,
  disabled,
}: {
  control: Control<MemorySettingsValues>
  disabled: boolean
}) {
  const { t } = useTranslation()
  return (
    <FormField
      control={control}
      name="permissions"
      render={({ field }) => (
        <SettingField label={t('memory.fields.permission')}>
          <Select
            disabled={disabled}
            value={field.value}
            onValueChange={field.onChange}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="me">{t('memory.fields.onlyMe')}</SelectItem>
              <SelectItem value="team">{t('memory.fields.team')}</SelectItem>
            </SelectContent>
          </Select>
        </SettingField>
      )}
    />
  )
}

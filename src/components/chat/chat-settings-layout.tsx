import React from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

/**
 * 设置项标签组件
 */
export const SettingLabel: React.FC<{
  children: React.ReactNode
  tooltip?: string
  htmlFor?: string
}> = ({ children, tooltip, htmlFor }) => (
  <Label
    htmlFor={htmlFor}
    className="cursor-pointer text-sm font-medium text-fg"
    title={tooltip}
  >
    {children}
  </Label>
)

/**
 * 设置项行组件
 */
export const SettingRow: React.FC<{
  label: string
  tooltip?: string
  children: React.ReactNode
  vertical?: boolean
}> = ({ label, tooltip, children, vertical = false }) => (
  <div className={vertical ? 'space-y-2' : 'flex items-center justify-between'}>
    <SettingLabel tooltip={tooltip}>{label}</SettingLabel>
    {children}
  </div>
)

/**
 * 聊天设置面板头部
 */
export const ChatSettingsHeader: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { t } = useTranslation()

  return (
    <div className="flex items-center justify-between border-b border-line-subtle p-4">
      <h2 className="text-base font-medium text-fg">
        {t('chat.settings.title')}
      </h2>
      <Button
        variant="ghost"
        size="sm"
        onClick={onClose}
        className="h-8 w-8 p-0"
        aria-label={t('common.close')}
      >
        <X className="h-4 w-4 text-fg-subtle" />
      </Button>
    </div>
  )
}

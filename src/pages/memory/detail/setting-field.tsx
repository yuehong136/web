import type { ReactNode } from 'react'
import {
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
} from '@/components/ui/form'

export function SettingField({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: ReactNode
}) {
  return (
    <FormItem className="space-y-space-sm">
      <FormLabel>{label}</FormLabel>
      <FormControl>{children}</FormControl>
      {description && (
        <FormDescription className="text-xs leading-relaxed whitespace-pre-line">
          {description}
        </FormDescription>
      )}
      <FormMessage />
    </FormItem>
  )
}

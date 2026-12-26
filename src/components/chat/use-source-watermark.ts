import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuthStore } from '@/stores'

/** Who is reading a source, and when: the lines of its watermark. */
export function useSourceWatermark(): [reader: string, date: string] {
  const { i18n } = useTranslation()
  const user = useAuthStore((state) => state.user)
  const locale = i18n.resolvedLanguage ?? i18n.language
  const reader = user?.email || user?.nickname || ''
  return useMemo(
    () => [reader, new Intl.DateTimeFormat(locale).format(new Date())],
    [reader, locale],
  )
}

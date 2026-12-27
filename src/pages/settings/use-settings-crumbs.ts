import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { PageTitleCrumb } from '@/components/patterns/title-crumbs'
import { useIsPhone } from '@/hooks/use-media-query'

/**
 * Where a settings page is. On a phone the menu button beside the title
 * already leads back to the settings list, so there it is left out.
 */
export function useSettingsCrumbs(parent?: PageTitleCrumb): PageTitleCrumb[] {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const label = parent?.label
  const to = parent?.to
  return useMemo(
    () => [
      ...(phone
        ? []
        : [{ label: t('settings.title'), to: '/settings/profile' }]),
      ...(label ? [{ label, to }] : []),
    ],
    [label, phone, t, to],
  )
}

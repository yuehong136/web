import { useQuery } from '@tanstack/react-query'
import { getCurrentLanguage, ensureLocaleLoaded } from '@/locales/i18n'

// A fresh Home route has not loaded the Studio vocabulary yet.
export function useTrialLocale() {
  const locale = getCurrentLanguage()
  return useQuery({
    queryKey: ['trial-locale', locale],
    queryFn: async () => {
      await ensureLocaleLoaded(locale, ['creative'])
      return true
    },
    staleTime: Infinity,
  })
}

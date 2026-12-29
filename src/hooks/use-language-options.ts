import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

// Parser and retrieval APIs store English names. Only the displayed label
// follows the interface language.
const languageCodes = new Map<string, string>([
  ['Arabic', 'ar'],
  ['Bulgarian', 'bg'],
  ['Chinese', 'zh'],
  ['Dutch', 'nl'],
  ['English', 'en'],
  ['French', 'fr'],
  ['German', 'de'],
  ['Greek', 'el'],
  ['Hindi', 'hi'],
  ['Indonesian', 'id'],
  ['Italian', 'it'],
  ['Japanese', 'ja'],
  ['Kannada', 'kn'],
  ['Korean', 'ko'],
  ['Portuguese BR', 'pt-BR'],
  ['Russian', 'ru'],
  ['Spanish', 'es'],
  ['Tamil', 'ta'],
  ['Telugu', 'te'],
  ['Thai', 'th'],
  ['Traditional Chinese', 'zh-Hant'],
  ['Turkish', 'tr'],
  ['Ukrainian', 'uk'],
  ['Vietnamese', 'vi'],
])

export function useLanguageOptions(
  options: readonly { value: string }[],
  saved?: string,
) {
  const { i18n } = useTranslation()
  const locale = i18n.resolvedLanguage || i18n.language
  return useMemo(() => {
    const names = new Intl.DisplayNames(locale, { type: 'language' })
    const translated = options.map(({ value }) => {
      const code = languageCodes.get(value)
      return { value, label: code ? (names.of(code) ?? value) : value }
    })
    if (saved && !translated.some(({ value }) => value === saved))
      translated.unshift({ value: saved, label: saved })
    return translated
  }, [options, locale, saved])
}

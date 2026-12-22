import { getCurrentLanguage } from '@/locales/i18n'

// Only numeric releases need a leading v. Keep provider tags and named drafts intact.
export function versionTag(version: string) {
  return /^\d/.test(version) ? 'v' + version : version
}

// A review must expose the exact byte count, even for large packages.
export function exactBytes(bytes: number) {
  return bytes.toLocaleString(getCurrentLanguage(), {
    style: 'unit',
    unit: 'byte',
  })
}

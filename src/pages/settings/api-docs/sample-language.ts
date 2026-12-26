import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { SAMPLE_LANGUAGES, type SampleLanguage } from './request-samples'

/** The language the request samples are shown in, on every entry and visit. */
export const useSampleLanguage = create<{ language: SampleLanguage }>()(
  persist(() => ({ language: 'curl' as SampleLanguage }), {
    name: 'api-docs-sample-language',
    version: 1,
    merge: (persisted, current) => {
      const stored = (persisted as { language?: unknown } | undefined)?.language
      return typeof stored === 'string' &&
        Object.hasOwn(SAMPLE_LANGUAGES, stored)
        ? { language: stored as SampleLanguage }
        : current
    },
  }),
)

import { describe, expect, it } from 'vitest'
import { createInstance } from 'i18next'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router'
import { navItems } from '@/components/layout/sidebar-config'
import { useDefaultSecondaryNavigation } from '@/components/layout/workbench-navigation'
import { ChatModelSelector } from '@/components/chat/ChatModelSelector'
import { EmbeddingModelSelector } from '@/components/knowledge/EmbeddingModelSelector'
import { namespacesForPath } from '../route-locales'
import {
  createI18nResources,
  loadLocaleNamespace,
  loadLocaleResource,
  localeCodes,
  namespaceCodes,
  normalizeLocale,
  type ProductLocale,
} from '../locale-registry'

const NavigationLabels = () => {
  const navigation = useDefaultSecondaryNavigation()
  return createElement(
    'nav',
    null,
    Object.values(navigation)
      .flatMap((section) => [
        section.title,
        ...section.groups.flatMap((group) =>
          group.items.map((item) => item.title),
        ),
      ])
      .join(' · '),
  )
}

const renderCold = async (
  locale: ProductLocale,
  path: string,
  view: ReactNode,
) => {
  const instance = createInstance()
  await instance.init({
    lng: locale,
    fallbackLng: false,
    saveMissing: true,
    resources: {
      [locale]: {
        translation: await loadLocaleResource(locale, namespacesForPath(path)),
      },
    },
  })
  const missing: string[] = []
  instance.on('missingKey', (_locales, _namespace, key) => missing.push(key))
  const html = renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n: instance },
      createElement(MemoryRouter, { initialEntries: [path] }, view),
    ),
  )
  expect(missing, `${locale}${path}`).toEqual([])
  return { instance, html }
}

const flatten = (value: unknown, prefix = ''): string[] => {
  if (!value || typeof value !== 'object') return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  )
}

describe('lazy locale resource registry', () => {
  it('normalizes supported variants before they reach i18next', () => {
    expect(normalizeLocale(' en_GB ')).toBe('en-US')
    expect(normalizeLocale('zh-Hans-CN')).toBe('zh-CN')
    expect(normalizeLocale('zh_CN')).toBe('zh-CN')
    expect(normalizeLocale(' KO_kr ')).toBe('ko-KR')
    expect(normalizeLocale('ko')).toBe('ko-KR')
    expect(normalizeLocale('fr-FR')).toBeUndefined()
    expect(normalizeLocale(null)).toBeUndefined()
  })

  it('loads each registered language and domain including named exports', async () => {
    for (const locale of localeCodes) {
      for (const domain of namespaceCodes) {
        const resource = await loadLocaleNamespace(locale, domain)
        expect(resource, `${locale}/${domain}`).toBeTypeOf('object')
        expect(Object.keys(resource).length).toBeGreaterThan(0)
      }
    }
    expect(await loadLocaleNamespace('en-US', 'appearance')).toHaveProperty(
      'appearance',
    )
    expect(await loadLocaleNamespace('en-US', 'common')).toHaveProperty('modal')
  })

  it('matches the explicit compatibility catalog while allowing a single-domain resource request', async () => {
    const complete = await createI18nResources()
    for (const locale of localeCodes) {
      const legacy =
        locale !== 'zh-CN'
          ? (await import('../en-US')).default
          : (await import('../zh-CN')).default
      expect(flatten(complete[locale].translation).sort()).toEqual(
        flatten(legacy).sort(),
      )
    }
    expect(Object.keys(await loadLocaleResource('en-US', ['home']))).toEqual([
      'home',
    ])
  })

  it('resolves every global navigation label on a cold route load', async () => {
    for (const locale of localeCodes) {
      for (const path of [
        ...navItems.map((item) => item.href),
        '/agent/fixture',
        '/settings',
        '/mcp-chat',
      ]) {
        const { instance } = await renderCold(
          locale,
          path,
          createElement(NavigationLabels),
        )
        for (const item of navItems) {
          expect(
            instance.exists(item.titleKey),
            `${locale}${path}: ${item.titleKey}`,
          ).toBe(true)
        }
      }
    }
  })

  it.each(localeCodes)(
    'loads search controls without the administration catalog in %s',
    async (locale) => {
      for (const path of ['/search', '/search/fixture', '/search/share']) {
        const { instance } = await renderCold(locale, path, null)
        for (const key of [
          'searchPage.settings.title',
          'searchPage.settings.knowledgeGraph',
          'searchPage.settings.summary',
          'searchPage.sharing.revoke',
          'knowledge.search.topResults',
        ]) {
          expect(instance.exists(key), key).toBe(true)
        }
        expect(instance.exists('settings.title')).toBe(false)
      }
      const { instance } = await renderCold(locale, '/settings/models', null)
      expect(instance.exists('settings.title')).toBe(true)
    },
  )

  it.each(localeCodes)(
    'loads one agent without the list catalog in %s',
    async (locale) => {
      for (const path of [
        '/agent/fixture',
        '/agent/fixture/',
        '/agent/fixture/explore',
      ]) {
        const { instance } = await renderCold(locale, path, null)
        expect(instance.exists('flow.exportJson')).toBe(true)
        expect(instance.exists('agents.exportJson')).toBe(false)
        expect(instance.exists('knowledge.compilation.newGroup'), path).toBe(
          path.endsWith('/explore'),
        )
      }
      for (const path of ['/agents', '/agents/log', '/agent-templates']) {
        const { instance } = await renderCold(locale, path, null)
        expect(instance.exists('agents.exportJson'), path).toBe(true)
        expect(instance.exists('knowledge.compilation.newGroup'), path).toBe(
          true,
        )
      }
    },
  )

  it('renders shared model selectors with only the consuming route resources', async () => {
    for (const locale of localeCodes) {
      for (const path of [
        '/home',
        '/explore',
        '/search/fixture',
        '/studio/create-app',
        '/tools/auto-fill',
        '/mcp-chat',
      ]) {
        await renderCold(
          locale,
          path,
          createElement(ChatModelSelector, {
            models: {},
            selectedModelName: null,
            onSelect: () => undefined,
          }),
        )
      }
      for (const path of [
        '/knowledge',
        '/memory',
        '/memory/fixture/settings',
      ]) {
        await renderCold(
          locale,
          path,
          createElement(EmbeddingModelSelector, {
            modelProviders: {},
            selectedModelId: null,
            onSelect: () => undefined,
          }),
        )
      }
    }
  })
})

it.each(localeCodes)(
  'renders model editing, username limits, top values and channel copy in %s',
  async (locale) => {
    const instance = createInstance()
    await instance.init({
      lng: locale,
      fallbackLng: false,
      resources: {
        [locale]: {
          translation: await loadLocaleResource(locale, [
            'settings',
            'common',
            'knowledge',
            'search',
            'channel',
          ]),
        },
      },
    })
    expect(instance.t('knowledge.search.badges.topK', { value: 37 })).toContain(
      '37',
    )
    expect(instance.t('common.nicknameValidation.nameMaxLength')).toContain(
      '100',
    )
    expect(
      instance.t('settings.models.connection.verifiedModel', {
        name: 'demo-name',
      }),
    ).toContain('demo-name')
    expect(
      instance.t('settings.models.localModel.editTitle', { provider: 'Demo' }),
    ).toContain('Demo')
    for (const key of [
      'common.nicknameValidation.nameInvalidCharacters',
      'knowledge.search.topResults',
      'searchPage.workspace.topResults',
      'settings.models.instances.editModelTypes',
      'settings.models.instances.nameTaken',
      'settings.models.instances.invalidName',
      'settings.filter.label',
      'channel.title',
    ]) {
      expect(instance.t(key)).not.toBe(key)
      expect(instance.t(key).trim()).not.toBe('')
    }
  },
)

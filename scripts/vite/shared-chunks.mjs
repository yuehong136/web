/**
 * Small modules of ours that a page always loads together, one file per set.
 *
 * Automatic chunking makes a file for every combination of pages that share
 * a module. It cannot know that the workbench frame is there before any
 * signed-in page, or that every document starts with the same handful of
 * modules, so those end up as dozens of files of under 2 KB each. With the
 * sets below (2026-12-27) a cold visit asks for 82 files instead of 104 on
 * Home, 105 instead of 129 on Search, 120 instead of 142 in the Agent editor
 * and 25 instead of 34 on the sign-in page. Each page loads 5 to 10 KB gzip
 * less as well: one file compresses better than ten.
 *
 * A module belongs to a set when whoever loads it loads the others too, or
 * misses out on about 1 KB of them at most. Left out for that reason: the
 * model catalogue (Skills and the media pages read a part of it, and would
 * load 12 KB more). What a set imports counts as well, above all for the
 * first requests of a page, which leave before its code is in: one module of
 * theirs in `workbench-frame` makes them wait for the whole interface. Look
 * at the readers with `npm run profile:routes` before adding a module, and
 * run `npm run check:chunk-cycles` after it.
 */
export const SHARED_CHUNKS = [
  {
    // What the application, the shared agent page and the chat widget all
    // start with, together with everything these modules import. The packages
    // claimed by the framework, icon and Base UI groups stay in those.
    name: 'document',
    withDependencies: true,
    priority: 3,
    modules: [
      'src/entrypoints/render-root.tsx',
      'src/entrypoints/runtime-selection.ts',
      'src/entrypoints/embedded-document.ts',
      'src/components/layout/route-document.tsx',
      'src/components/ui/app-toaster.tsx',
      'src/components/ui/tooltip-provider.tsx',
      'src/hooks/use-document-locale.ts',
      'src/lib/idle.ts',
      'src/lib/query-client.ts',
      'src/lib/route-data.ts',
      'src/lib/route-loading.tsx',
      'src/locales/locale-boundary.tsx',
      'src/pages/error/index.ts',
      'node_modules/@tanstack/react-query/build/modern/QueryClientProvider.js',
    ],
  },
  {
    // The user's team, which `workbench-route-data` asks for before any page
    // code is in, and paged queries, which the first requests of Images,
    // Videos and an agent's runs need. Apart from the frame, so that those
    // requests do not wait for the interface.
    name: 'workbench-data',
    modules: [
      'node_modules/@tanstack/query-core/build/modern/infiniteQueryObserver.js',
      'node_modules/@tanstack/react-query/build/modern/useInfiniteQuery.js',
      'src/api/legacy-fallback.ts',
      'src/api/team.ts',
      'src/hooks/use-team-request.ts',
      'src/types/team.ts',
    ],
  },
  {
    // The rail, the conversation list and the command registry behind them:
    // loaded with `Layout`, before any signed-in page. `commands/keyboard`
    // is not one of them, the shared agent page reads it without the frame.
    name: 'workbench-frame',
    modules: [
      'src/components/layout/home-activity-mark.css',
      'src/components/layout/home-activity-mark.tsx',
      'src/components/layout/sidebar-config.ts',
      'src/components/layout/sidebar-utilities.tsx',
      'src/components/layout/SidebarConversations.tsx',
      'src/components/layout/use-workbench-viewport.ts',
      'src/components/layout/workbench-navigation.tsx',
      'src/components/patterns/scroll-load-more.tsx',
      'src/hooks/use-chat-request.ts',
      'src/hooks/use-home-conversation.ts',
      'src/hooks/use-page-href.ts',
      'src/hooks/use-pending-team-invitations.ts',
      'src/lib/chat-runs/home-activity.ts',
      'src/lib/commands/command-provider.tsx',
      'src/lib/commands/index.ts',
      'src/lib/commands/navigation.ts',
      'src/lib/commands/recent-destinations.ts',
      'src/lib/commands/registry.ts',
      'src/stores/recents.ts',
      'src/stores/team.ts',
      'src/utils/conversation-utils.ts',
      'node_modules/lucide-react/dist/esm/icons/palette.mjs',
      'node_modules/zustand/esm/vanilla/shallow.mjs',
    ],
  },
  {
    // The search app's requests, which its list, its settings and its page
    // all make.
    name: 'search-data',
    modules: [
      'src/api/search.ts',
      'src/hooks/use-search-request.ts',
      'src/pages/search/constants.ts',
      'src/pages/search/search-route-data.ts',
      'src/types/search.ts',
    ],
  },
  {
    // What a settings page is laid out with.
    name: 'settings-page',
    modules: [
      'src/components/page-templates/settings-template.tsx',
      'src/components/patterns/setting-row.tsx',
      'src/pages/settings/use-settings-crumbs.ts',
    ],
  },
]

/** The sets as Rolldown `codeSplitting.groups`. */
export function sharedChunkGroups() {
  return SHARED_CHUNKS.map(
    ({ name, modules, priority = 0, withDependencies = false }) => ({
      name,
      priority,
      // A set takes only what it names: with its dependencies it would grow
      // into most of the application.
      includeDependenciesRecursively: withDependencies,
      test: new RegExp(
        `[\\\\/](?:${modules
          .map((module) =>
            module.replaceAll('.', '\\.').replaceAll('/', '[\\\\/]'),
          )
          .join('|')})$`,
      ),
    }),
  )
}

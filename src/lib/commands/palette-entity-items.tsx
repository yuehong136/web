import * as React from 'react'
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { MessageSquare, Plug, Workflow } from 'lucide-react'
import { CANVAS_CATEGORIES, COMPILATION_GROUP } from '@/types/agent'
import { agentAPI } from '@/api/agent'
import { ROUTES } from '@/constants'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import {
  chatKeys,
  mergeConversations,
  useFetchConversationsByDialog,
  type ConversationPages,
} from '@/hooks/use-chat-request'
import { useConversationTitles } from '@/hooks/use-conversation-titles'
import { useDialogApps } from '@/hooks/use-dialog-apps'
import {
  useHomeConversation,
  type HomeVisitRequest,
} from '@/hooks/use-home-conversation'
import { useFetchKnowledgeList } from '@/hooks/use-knowledge-request'
import { mcpServerListQueryOptions } from '@/hooks/use-mcp-request'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { buildAgentCanvasPath, resolveLocalizedText } from '@/lib/agent-entry'
import { conversationPath } from '@/lib/conversation-address'
import { getCurrentLanguage } from '@/locales/i18n'
import { useHomeStore } from '@/stores/home'
import type { DialogApp } from '@/types/api'
import { formatRelativeTime } from '@/utils/conversation-utils'
import { MCP_PATH } from '@/pages/settings/settings-routes'
import { matchesQuery } from './match'
import type { PaletteItem } from './palette-items'

/** Rows per data group; the palette is a jump list, not a browser. */
const GROUP_LIMIT = 6

/** The list Home reads for its connectors; the names are matched here. */
const connectorsQuery = mcpServerListQueryOptions({ page_size: 100 })

const byRecent = <T extends { update_time?: number }>(items: T[]) =>
  [...items].sort((a, b) => (b.update_time ?? 0) - (a.update_time ?? 0))

/**
 * Conversations, knowledge bases and chat apps from existing endpoints. There
 * is no cross-app session list, so conversations come from the app lists
 * already in the Query cache plus the current Home app, matched by title. A
 * query also reads the pages of those lists that are not loaded yet.
 * Knowledge bases use the list endpoint's `keywords`; apps are matched by name
 * in the shared app list. Agents and connectors are looked up only while
 * searching: without a query their own pages are one "Go to" away.
 */
export const usePaletteEntityItems = (
  query: string,
  onClose: () => void,
): { items: PaletteItem[]; loading: boolean } => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const keywords = useDebouncedValue(query.trim(), 250)
  const home = useHomeConversation()
  const homeApp = home.app
  const { data: apps = [], isLoading: appsLoading } = useDialogApps()
  // Loads the current app's list into the cache read below.
  useFetchConversationsByDialog(home.appId, home.conversationId)
  const { knowledgeBases, isLoading: knowledgeLoading } = useFetchKnowledgeList(
    { keywords: keywords || undefined, page_size: 8 },
  )

  const searching = query.trim().length > 0
  const { data: agentPage, isFetching: agentsLoading } = useQuery({
    queryKey: agentQueryKeys.names(keywords),
    queryFn: () =>
      agentAPI.listAgents({
        keywords,
        page: 1,
        page_size: 8,
        canvas_category: CANVAS_CATEGORIES,
      }),
    enabled: searching && keywords.length > 0,
    placeholderData: keepPreviousData,
  })
  const { data: connectorPage, isLoading: connectorsLoading } = useQuery({
    ...connectorsQuery,
    enabled: searching,
  })

  const appsById = React.useMemo(() => {
    const map = new Map<string, DialogApp>(apps.map((app) => [app.id, app]))
    if (homeApp) map.set(homeApp.id, homeApp)
    return map
  }, [apps, homeApp])

  const cachedLists = queryClient
    .getQueriesData<ConversationPages>({
      queryKey: [...chatKeys.conversations(), 'byDialog'],
    })
    .flatMap(([key, data]) => {
      const appId = String(key[3] ?? '')
      return data && key.length === chatKeys.conversationsByDialog('').length
        ? [{ appId, pages: data.pages }]
        : []
    })
  const partial = cachedLists
    .filter(
      ({ appId, pages }) =>
        searching && pages.at(-1)?.hasMore && appsById.has(appId),
    )
    .map(({ appId }) => appId)
  const titles = useConversationTitles(partial)

  return React.useMemo(() => {
    const openConversation = (app: DialogApp, id: string) => {
      navigate(conversationPath(ROUTES.HOME, app.id, id))
      onClose()
    }
    const startWith = (app: DialogApp) => {
      useHomeStore.getState().selectApp(app)
      navigate(ROUTES.HOME, {
        state: { newChat: true } satisfies HomeVisitRequest,
      })
      onClose()
    }
    const time = (value: number | string | undefined) =>
      formatRelativeTime(value, {
        locale: getCurrentLanguage(),
        format: (key, count) =>
          t(`desktop.conversations.time.${key}`, { count }),
      })

    const seen = new Set<string>()
    const conversations = cachedLists.flatMap(({ appId, pages }) => {
      const app = appsById.get(appId)
      if (!app) return []
      return mergeConversations(
        ...pages.map((page) => page.sessions),
        titles.lists[partial.indexOf(appId)] ?? [],
      ).map((conversation) => ({ app, conversation }))
    })
    const conversationItems = byRecent(
      conversations.map(({ app, conversation }) => ({
        app,
        conversation,
        update_time: conversation.update_time,
      })),
    )
      .filter(({ conversation }) => {
        if (seen.has(conversation.id)) return false
        seen.add(conversation.id)
        const title =
          conversation.name ||
          conversation.title ||
          t('desktop.conversations.untitled')
        return matchesQuery(title, query)
      })
      .slice(0, GROUP_LIMIT)
      .map<PaletteItem>(({ app, conversation }) => ({
        value: `conversation ${conversation.id}`,
        group: 'conversations',
        title:
          conversation.name ||
          conversation.title ||
          t('desktop.conversations.untitled'),
        subtitle: app.name,
        meta: time(conversation.update_time || conversation.update_date),
        icon: (
          <MessageSquare
            className="size-icon-sm text-fg-subtle"
            aria-hidden="true"
          />
        ),
        run: () => openConversation(app, conversation.id),
      }))

    const knowledgeItems = knowledgeBases
      .filter((knowledge) =>
        matchesQuery(`${knowledge.name} ${knowledge.description ?? ''}`, query),
      )
      .slice(0, GROUP_LIMIT)
      .map<PaletteItem>((knowledge) => ({
        value: `knowledge ${knowledge.id}`,
        group: 'knowledge',
        title: knowledge.name,
        subtitle: t('desktop.commands.palette.documents', {
          count: knowledge.doc_num ?? 0,
        }),
        icon: (
          <EntityAvatar
            name={knowledge.name}
            src={knowledge.avatar}
            seed={knowledge.id}
            size="2xs"
          />
        ),
        run: () => {
          navigate(`${ROUTES.KNOWLEDGE}/${knowledge.id}`)
          onClose()
        },
      }))

    const appItems = byRecent(apps)
      .filter((app) =>
        matchesQuery(`${app.name} ${app.description ?? ''}`, query),
      )
      .slice(0, GROUP_LIMIT)
      .map<PaletteItem>((app) => ({
        value: `app ${app.id}`,
        group: 'apps',
        title: app.name,
        subtitle: app.description || undefined,
        meta: t('desktop.commands.palette.startChat'),
        icon: (
          <EntityAvatar
            name={app.name}
            src={app.icon}
            seed={app.id}
            size="2xs"
          />
        ),
        run: () => startWith(app),
      }))

    const agentItems = (searching ? (agentPage?.canvas ?? []) : [])
      .filter((agent) => agent.type !== COMPILATION_GROUP)
      .map((agent) => ({
        agent,
        title: resolveLocalizedText(agent.title, '', getCurrentLanguage()),
        description: resolveLocalizedText(
          agent.description,
          '',
          getCurrentLanguage(),
        ),
      }))
      .filter(
        ({ title, description }) =>
          title && matchesQuery(`${title} ${description}`, query),
      )
      .slice(0, GROUP_LIMIT)
      .map<PaletteItem>(({ agent, title, description }) => ({
        value: `agent ${agent.id}`,
        group: 'agents',
        title,
        subtitle: description || undefined,
        icon: agent.avatar ? (
          <EntityAvatar
            name={title}
            src={agent.avatar}
            seed={agent.id}
            size="2xs"
          />
        ) : (
          <Workflow
            className="size-icon-sm text-fg-subtle"
            aria-hidden="true"
          />
        ),
        run: () => {
          navigate(buildAgentCanvasPath(agent.id, agent))
          onClose()
        },
      }))

    const connectorItems = (searching ? (connectorPage?.mcp_servers ?? []) : [])
      .filter((server) =>
        matchesQuery(`${server.name} ${server.description ?? ''}`, query),
      )
      .slice(0, GROUP_LIMIT)
      .map<PaletteItem>((server) => ({
        value: `connector ${server.id}`,
        group: 'connectors',
        title: server.name,
        subtitle: server.description || undefined,
        icon: (
          <Plug className="size-icon-sm text-fg-subtle" aria-hidden="true" />
        ),
        run: () => {
          navigate(`${MCP_PATH}?server=${encodeURIComponent(server.id)}`)
          onClose()
        },
      }))

    return {
      items: [
        ...conversationItems,
        ...knowledgeItems,
        ...appItems,
        ...agentItems,
        ...connectorItems,
      ],
      loading:
        appsLoading ||
        knowledgeLoading ||
        agentsLoading ||
        connectorsLoading ||
        titles.isSearching ||
        keywords !== query.trim(),
    }
  }, [
    agentPage,
    agentsLoading,
    apps,
    appsById,
    appsLoading,
    cachedLists,
    connectorPage,
    connectorsLoading,
    keywords,
    knowledgeBases,
    knowledgeLoading,
    navigate,
    onClose,
    partial,
    query,
    searching,
    t,
    titles,
  ])
}

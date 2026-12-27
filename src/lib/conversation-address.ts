import { useMemo } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { ROUTES } from '@/constants'

/** The pages that keep their open conversation in the address. */
export type ConversationPage = typeof ROUTES.HOME | typeof ROUTES.EXPLORE

export interface ConversationAddress {
  appId: string | null
  conversationId: string | null
  /** Something follows the page, but not the ids it should be. */
  isBroken: boolean
}

const PAGES: readonly ConversationPage[] = [ROUTES.HOME, ROUTES.EXPLORE]
const ID = /^[\w-]{1,64}$/

/**
 * The route of such a page. One pattern, so that opening a conversation, or
 * giving a new one its id, keeps the page mounted.
 */
export const conversationRoute = (page: ConversationPage) =>
  `${page}/:appId?/:conversationId?`

/**
 * The address of a conversation, of an app alone, or of the page without one.
 * A session is read by the app it belongs to, so both ids are in it, and
 * nothing else ever is.
 */
export const conversationPath = (
  page: ConversationPage,
  appId: string,
  conversationId?: string | null,
) =>
  [page, ...(appId ? [appId, conversationId] : [])]
    .flatMap((part, index) =>
      part ? [index ? encodeURIComponent(part) : part] : [],
    )
    .join('/')

/** What an address says is open on the page. */
export function readConversationAddress(
  page: ConversationPage,
  pathname: string,
): ConversationAddress {
  const params = matchPath(conversationRoute(page), pathname)?.params
  const ids = [params?.appId, params?.conversationId]
  const isBroken = ids.some((id) => id !== undefined && !ID.test(id))
  const [appId = null, conversationId = null] = isBroken ? [] : ids
  return { appId, conversationId, isBroken }
}

export function useConversationAddress(
  page: ConversationPage,
): ConversationAddress {
  const { pathname } = useLocation()
  return useMemo(
    () => readConversationAddress(page, pathname),
    [page, pathname],
  )
}

/**
 * The page an address belongs to, whatever is open in it: going from one
 * conversation to the next is not a change of page.
 */
export const pageOfAddress = (pathname: string): string =>
  PAGES.find((page) => matchPath(conversationRoute(page), pathname)) ?? pathname

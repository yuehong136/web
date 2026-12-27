import { useLocation } from 'react-router-dom'
import { ROUTES } from '@/constants'
import { useHomePlace } from '@/lib/chat-runs/home-activity'
import { pageOfAddress } from '@/lib/conversation-address'

/**
 * Where a page's entry in the frame leads: to the page as it was left. Home
 * keeps its place while it is away; the page that is open stays where it is,
 * so its own entry never closes a conversation.
 */
export function usePageHref() {
  const { pathname } = useLocation()
  const homePlace = useHomePlace()
  return (href: string) =>
    href === ROUTES.HOME
      ? homePlace
      : href === pageOfAddress(pathname)
        ? pathname
        : href
}

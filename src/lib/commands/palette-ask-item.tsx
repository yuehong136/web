import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { BrandGlyph } from '@/components/layout/brand-glyph'
import { ROUTES } from '@/constants'
import { useNewChat } from '@/hooks/use-home-conversation'
import { useHomeActivity } from '@/lib/chat-runs/home-activity'
import { pageOfAddress } from '@/lib/conversation-address'
import { useAuthStore } from '@/stores/auth'
import { useHomeStore } from '@/stores/home'
import type { PaletteItem } from './palette-items'

/**
 * The last row while something is typed: hands the words to Home as the
 * question of a new conversation. Home decides whether it can be sent now
 * (`use-home-question`); this only says what to expect.
 */
export const usePaletteAskItem = (
  query: string,
  onClose: () => void,
): PaletteItem | null => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const startNewChat = useNewChat()
  const { pathname } = useLocation()
  const user = useAuthStore((state) => state.user)
  const { activity, place } = useHomeActivity()
  const answering = activity === 'running'
  const text = query.trim()
  if (!text) return null
  return {
    value: 'ask',
    group: 'ask',
    title: t('desktop.commands.palette.ask', { query: text }),
    meta: answering
      ? t('desktop.commands.palette.askLater')
      : t('desktop.commands.palette.startChat'),
    icon: <BrandGlyph className="size-icon-sm" />,
    run: () => {
      const id = Date.now()
      useHomeStore.getState().askQuestion({
        id,
        text,
        identity: `${user?.id ?? ''}:${user?.tenant_id ?? ''}`,
      })
      // An editor with unsaved work can hold this visit. The question then
      // belongs to it alone, and does not send itself the next time.
      const visit = { question: id }
      // Home itself knows whether its conversation is busy; from elsewhere only
      // a running answer has to be found again.
      if (pageOfAddress(pathname) === ROUTES.HOME)
        navigate(pathname, { state: visit })
      else if (answering) navigate(place, { state: visit })
      else startNewChat(visit)
      onClose()
    },
  }
}

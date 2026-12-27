import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import { adminAPI, getAdminToken, setAdminToken } from '@/api/admin'
import { AdminLoginForm } from './admin-login-form'

/**
 * Pages of the separate admin service: the administrator sign-in until a
 * token is stored, then the page. A stored token is verified once; a
 * rejected one returns to the sign-in.
 */
export function AdminGate({
  children,
}: {
  children: (logout: () => void) => ReactNode
}) {
  const { t } = useTranslation()
  const [authed, setAuthed] = useState(() => !!getAdminToken())

  useEffect(() => {
    const token = getAdminToken()
    if (!token) return
    adminAPI.verify().catch(() => {
      if (getAdminToken() !== token) return
      setAdminToken(null)
      setAuthed(false)
    })
  }, [])

  const logout = useCallback(() => {
    void adminAPI
      .logout()
      .catch(() => toast.error(t('settings.admin.messages.actionFailed')))
    setAuthed(false)
  }, [t])

  return authed ? (
    children(logout)
  ) : (
    <AdminLoginForm onSuccess={() => setAuthed(true)} />
  )
}

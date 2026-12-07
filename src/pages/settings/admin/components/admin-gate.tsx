import { useCallback, useEffect, useState, type ReactNode } from 'react'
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
  const [authed, setAuthed] = useState(() => !!getAdminToken())

  useEffect(() => {
    if (!getAdminToken()) return
    adminAPI.verify().catch(() => {
      setAdminToken(null)
      setAuthed(false)
    })
  }, [])

  const logout = useCallback(() => {
    setAdminToken(null)
    setAuthed(false)
  }, [])

  return authed ? (
    children(logout)
  ) : (
    <AdminLoginForm onSuccess={() => setAuthed(true)} />
  )
}

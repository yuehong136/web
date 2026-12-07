import React from 'react'
import { PlatformKind, usePlatform } from '@/platform'
import { LoginConversation } from './components/login-conversation'

export const LoginPage: React.FC = () => {
  const platform = usePlatform()
  return <LoginConversation desktop={platform.kind === PlatformKind.DESKTOP} />
}

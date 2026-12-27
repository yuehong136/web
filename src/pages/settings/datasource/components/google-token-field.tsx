import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileUp } from 'lucide-react'
import { apiClient } from '@/api/client'
import { datasourceAPI } from '@/api/datasource'
import { useFormInstance } from '@/components/dynamic-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  googleAuthorizationLink,
  googleCredentialLimit,
  parseGoogleCredentials,
} from '../constants/google'
import { DataSourceKey } from '../types'

type GoogleSource = DataSourceKey.GMAIL | DataSourceKey.GOOGLE_DRIVE

interface GoogleTokenFieldProps {
  source: GoogleSource
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

export function GoogleCredentialReplacement({
  value,
  onChange,
  disabled,
}: {
  value: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const form = useFormInstance()
  return (
    <div className="flex flex-wrap items-center gap-space-sm">
      {!value && (
        <output className="text-sm text-fg">
          {t('datasource.google.saved')}
        </output>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled}
        onClick={() => {
          if (value) {
            form.resetField('config.credentials.google_tokens')
            form.resetField('config.credentials.google_primary_admin')
          }
          onChange(!value)
        }}
      >
        {t(value ? 'common.cancel' : 'datasource.google.replace')}
      </Button>
    </div>
  )
}

export function GoogleTokenField({
  source,
  value,
  onChange,
  disabled,
}: GoogleTokenFieldProps) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const version = useRef(0)
  const client = useRef<{
    id: string
    credentials: string
    owner: () => boolean
  } | null>(null)
  const popup = useRef<Window | null>(null)
  const [phase, setPhase] = useState<'idle' | 'reading' | 'ready' | 'waiting'>(
    'idle',
  )
  const [manual, setManual] = useState(false)
  const [error, setError] = useState('')
  const gmail = source === DataSourceKey.GMAIL

  function stop() {
    ++version.current
    popup.current?.close()
    popup.current = null
  }
  useEffect(
    () => () => {
      stop()
      client.current = null
    },
    [],
  )

  function reset() {
    stop()
    client.current = null
    setError('')
    setPhase('idle')
    setManual(false)
    onChange('')
  }

  function apply(raw: string) {
    const parsed = parseGoogleCredentials(raw)
    if (!parsed) {
      setError('datasource.google.invalid')
      setPhase('idle')
      return
    }
    setManual(false)
    setError('')
    if (parsed.type === 'client') {
      client.current = { ...parsed, owner: apiClient.captureOwner() }
      setPhase('ready')
      return
    }
    setPhase('idle')
    onChange(parsed.credentials)
  }

  async function upload(files: File[]) {
    if (!files.length) return
    reset()
    const [file] = files
    if (
      files.length !== 1 ||
      file.webkitRelativePath ||
      !/\.json$/i.test(file.name) ||
      file.size > googleCredentialLimit
    ) {
      setError('datasource.google.single')
      return
    }
    const ticket = version.current
    const current = apiClient.captureOwner()
    setPhase('reading')
    try {
      const text = await file.text()
      if (version.current !== ticket) return
      if (!current()) return reset()
      apply(text)
    } catch {
      if (version.current !== ticket) return
      if (!current()) return reset()
      setError('datasource.google.invalid')
      setPhase('idle')
    }
  }

  async function authorize() {
    const config = client.current
    if (!config || popup.current || disabled) return
    if (!config.owner()) return reset()
    const win = window.open(
      'about:blank',
      '_blank',
      'popup,width=600,height=750',
    )
    if (!win) {
      setError('datasource.google.blocked')
      return
    }
    win.opener = null
    popup.current = win
    const ticket = ++version.current
    const owner = apiClient.captureOwner()
    const current = () => version.current === ticket && owner()
    setError('')
    setPhase('waiting')
    try {
      const { startGmail, pollGmail, startGoogleDrive, pollGoogleDrive } =
        datasourceAPI.oauth
      const start = gmail ? startGmail : startGoogleDrive
      const poll = gmail ? pollGmail : pollGoogleDrive
      const flow = await start({ credentials: config.credentials })
      if (!current()) return
      win.location.replace(googleAuthorizationLink(flow, config.id))
      const deadline = Date.now() + Math.min(flow.expires_in, 900) * 1000
      while (Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500))
        if (!current()) return
        if (Date.now() >= deadline) break
        // A successful callback may have closed the popup just before this poll.
        const closed = win.closed
        const result = await poll({ flow_id: flow.flow_id })
        if (!current()) return
        if (result.status === 'completed') {
          const tokens = parseGoogleCredentials(result.credentials)
          if (tokens?.type !== 'tokens' || tokens.id !== config.id)
            throw new Error('Invalid Google OAuth result')
          client.current = null
          onChange(tokens.credentials)
          return
        }
        if (closed) {
          setError('datasource.oauthError')
          return
        }
      }
      setError('datasource.oauthTimeout')
    } catch {
      if (current()) setError('datasource.oauthError')
    } finally {
      if (version.current === ticket) {
        stop()
        if (!owner()) client.current = null
        setPhase(client.current ? 'ready' : 'idle')
      }
    }
  }

  if (value)
    return (
      <div className="flex flex-wrap items-center gap-space-sm">
        <output className="text-sm text-fg">
          {t('datasource.google.saved')}
        </output>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={reset}
        >
          {t('datasource.google.replace')}
        </Button>
      </div>
    )
  return (
    <div className="space-y-space-sm">
      <div hidden>
        <Input
          ref={input}
          type="file"
          accept=".json,application/json"
          disabled={disabled || phase === 'waiting'}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            void upload(files)
          }}
        />
      </div>
      {manual && (
        <Input
          type="password"
          autoComplete="new-password"
          aria-label={t('datasource.google.paste')}
          placeholder={t('datasource.google.paste')}
          disabled={disabled}
          onChange={(event) => {
            if (event.target.value.trim()) apply(event.target.value)
            else setError('')
          }}
        />
      )}
      <div className="flex flex-wrap items-center gap-space-sm">
        {phase === 'waiting' ? (
          <output className="text-sm text-fg-muted">
            {t('datasource.waitingForAuth')}
          </output>
        ) : (
          <>
            {phase === 'ready' && (
              <Button
                type="button"
                size="sm"
                disabled={disabled}
                onClick={authorize}
              >
                {t(
                  gmail
                    ? 'datasource.authenticateWithGmail'
                    : 'datasource.authenticateWithGoogle',
                )}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => input.current?.click()}
            >
              <FileUp aria-hidden className="size-icon-sm" />
              {t('datasource.google.upload')}
            </Button>
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => {
            if (phase === 'waiting') {
              stop()
              setPhase('ready')
            } else if (phase !== 'idle' || manual) reset()
            else setManual(true)
          }}
        >
          {phase === 'idle' && !manual
            ? t('datasource.google.paste')
            : t('common.cancel')}
        </Button>
      </div>
      {phase === 'idle' && !manual && (
        <p className="text-sm text-fg-muted">{t('datasource.google.hint')}</p>
      )}
      {phase === 'reading' && (
        <output className="text-sm text-fg-muted">
          {t('datasource.google.reading')}
        </output>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger-fg">
          {t(error)}
        </p>
      )}
    </div>
  )
}

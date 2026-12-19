import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { datasourceAPI } from '@/api/datasource'
import { useFormInstance } from '@/components/dynamic-form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { boxAuthorizationLink, boxTokenJSON } from '../constants/box'

interface Props {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  editing: boolean
}

/** Poll our own connector endpoint. The Box browsing context has no opener. */
export function BoxAuthorization({
  value,
  onChange,
  disabled,
  editing,
}: Props) {
  const { t } = useTranslation()
  const { setValue } = useFormInstance()
  const [manual, setManual] = useState(false)
  const [clientId, setId] = useState('')
  const [secret, setSecret] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [notice, setNotice] = useState('')
  const attempt = useRef<Window | null>(null)
  function stop() {
    const popup = attempt.current
    attempt.current = null
    popup?.close()
  }
  useEffect(() => stop, [])
  const authorize = async () => {
    if (waiting || attempt.current) return
    const id = clientId.trim()
    if (!id || !secret.trim()) {
      setNotice('datasource.boxCredentialsRequired')
      return
    }
    const popup = window.open(
      'about:blank',
      '_blank',
      'popup,width=600,height=750',
    )
    if (!popup) {
      setNotice('datasource.box.blocked')
      return
    }
    attempt.current = popup
    popup.opener = null
    setWaiting(true)
    setNotice('')
    try {
      const flow = await datasourceAPI.oauth.startBox({
        client_id: id,
        client_secret: secret.trim(),
      })
      if (attempt.current !== popup) return
      popup.location.replace(boxAuthorizationLink(flow, id))
      const deadline = Date.now() + Math.min(flow.expires_in, 900) * 1000
      while (Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500))
        if (attempt.current !== popup) return
        const closed = popup.closed
        const result = await datasourceAPI.oauth.pollBox({
          flow_id: flow.flow_id,
        })
        if (attempt.current !== popup) return
        if (result.status === 'completed') {
          const tokens = boxTokenJSON(result.credentials, id)
          if (!tokens) throw new Error('Invalid authorization result')
          setValue('boxAuthPending', false)
          onChange(tokens)
          setId('')
          setSecret('')
          return
        }
        if (closed) {
          setNotice('datasource.oauthError')
          return
        }
      }
      setNotice('datasource.oauthTimeout')
    } catch {
      if (attempt.current === popup) setNotice('datasource.oauthError')
    } finally {
      if (attempt.current === popup) {
        stop()
        setWaiting(false)
      }
    }
  }
  if (value && !manual)
    return (
      <div className="flex flex-wrap items-center gap-space-sm">
        <output className="text-sm text-fg">
          {t('datasource.authSuccess')}
        </output>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onChange('')}
        >
          {t('datasource.box.change')}
        </Button>
      </div>
    )
  return (
    <div className="space-y-space-sm">
      {editing && (
        <p className="text-sm text-fg-muted">{t('datasource.box.saved')}</p>
      )}
      {manual ? (
        <Input
          type="password"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          aria-label={t('datasource.box.manual')}
          placeholder={t('datasource.box.manual')}
        />
      ) : (
        <>
          <Input
            autoComplete="off"
            aria-label={t('datasource.box.clientId')}
            placeholder={t('datasource.box.clientId')}
            value={clientId}
            onChange={(e) => {
              setId(e.target.value)
              setValue(
                'boxAuthPending',
                !!(e.target.value.trim() || secret.trim()),
              )
            }}
            disabled={disabled || waiting}
          />
          <Input
            type="password"
            autoComplete="new-password"
            aria-label={t('datasource.box.secret')}
            placeholder={t('datasource.box.secret')}
            value={secret}
            onChange={(e) => {
              setSecret(e.target.value)
              setValue(
                'boxAuthPending',
                !!(e.target.value.trim() || clientId.trim()),
              )
            }}
            disabled={disabled || waiting}
          />
        </>
      )}
      <div className="flex flex-wrap items-center gap-space-sm">
        {!manual &&
          (waiting ? (
            <>
              <output className="text-sm text-fg-muted">
                {t('datasource.waitingForAuth')}
              </output>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  stop()
                  setWaiting(false)
                }}
              >
                {t('common.cancel')}
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => void authorize()}
            >
              {t('datasource.authenticateWithBox')}
            </Button>
          ))}
        {!waiting && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => {
              setValue('boxAuthPending', false)
              setId('')
              setManual(!manual)
              setNotice('')
              setSecret('')
              onChange('')
            }}
          >
            {t(
              manual
                ? 'datasource.authenticateWithBox'
                : 'datasource.box.manual',
            )}
          </Button>
        )}
      </div>
      {notice && (
        <p role="alert" className="text-sm text-danger-fg">
          {t(notice)}
        </p>
      )}
    </div>
  )
}

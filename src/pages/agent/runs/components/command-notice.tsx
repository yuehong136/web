import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { useRunCommand } from '@/hooks/use-run-request'
import { errorKey } from '../run-copy'

type CommandNoticeProps = Pick<
  ReturnType<typeof useRunCommand>,
  'error' | 'unconfirmed' | 'pending' | 'confirm'
>

/** What became of the last command, unless it simply worked. */
export function CommandNotice({
  error,
  unconfirmed,
  pending,
  confirm,
}: CommandNoticeProps) {
  const { t } = useTranslation()
  if (unconfirmed)
    return (
      <Alert variant="warning" role="alert">
        <AlertTitle>{t('runs.pending.title')}</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-space-sm">
          <p>{t('runs.pending.description')}</p>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={confirm}
          >
            {t('runs.pending.action')}
          </Button>
        </AlertDescription>
      </Alert>
    )
  if (!error || pending) return null
  return (
    <Alert variant="warning" role="alert">
      <AlertDescription>{t(errorKey(error))}</AlertDescription>
    </Alert>
  )
}

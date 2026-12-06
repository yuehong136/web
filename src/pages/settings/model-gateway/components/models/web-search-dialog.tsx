import { useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type {
  GatewayCatalog,
  GatewaySearchProvider,
  GatewayWebSearchTrial,
} from '@/api/model-gateway'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  useTryGatewayWebSearch,
  useUpdateGatewaySettings,
} from '@/hooks/use-model-gateway-request'
import { getMutationErrorNotice } from '@/lib/mutation-error-feedback'
import { toast } from '@/lib/toast'
import { PREFIX, formatDuration, gatewayErrorKey } from '../../utils'
import {
  SEARCH_PROVIDERS,
  hostOf,
  keyIsSaved,
  searchDraftOf,
  searchInput,
  searchProvider,
  type SearchDraft,
} from '../../web-search'

const SEARCH = `${PREFIX}.models.webSearch`
/** The select has no empty value; this one stands for "switched off". */
const OFF = 'off'

/**
 * The search service behind the web searches the gateway runs for callers'
 * models. It can be tried before it is saved: what comes back is what a
 * model would be handed.
 */
export function WebSearchDialog({
  catalog,
  onClose,
}: {
  catalog: GatewayCatalog
  onClose: () => void
}) {
  const { t } = useTranslation()
  const saved = catalog.web_search
  const save = useUpdateGatewaySettings()
  const trial = useTryGatewayWebSearch()
  const [draft, setDraft] = useState<SearchDraft>(() => searchDraftOf(saved))
  const [query, setQuery] = useState('')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<GatewayWebSearchTrial | null>(null)
  const pending = save.isPending
  const provider = searchProvider(draft.provider)

  const change = (values: Partial<SearchDraft>) => {
    setDraft((current) => ({ ...current, ...values }))
    setErrorKey(null)
    setOutcome(null)
  }
  const close = () => {
    if (!pending) onClose()
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const result = searchInput(draft, saved)
    if (!result.ok) {
      setErrorKey(result.errorKey)
      return
    }
    try {
      await save.mutateAsync({ web_search: result.input })
      toast.success(t(`${PREFIX}.messages.saved`))
      onClose()
    } catch (error) {
      if (getMutationErrorNotice(error))
        setErrorKey(gatewayErrorKey(error, 'search'))
    }
  }

  const tryIt = async () => {
    const result = searchInput(draft, saved)
    if (!result.ok || result.input === null) {
      setErrorKey(result.ok ? `${SEARCH}.errors.provider` : result.errorKey)
      return
    }
    setErrorKey(null)
    setOutcome(null)
    try {
      setOutcome(
        await trial.mutateAsync({
          ...result.input,
          ...(query.trim() ? { query: query.trim() } : {}),
        }),
      )
    } catch (error) {
      if (getMutationErrorNotice(error))
        setErrorKey(gatewayErrorKey(error, 'search'))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      <DialogContent size="lg" showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{t(`${SEARCH}.title`)}</DialogTitle>
          <DialogDescription>{t(`${SEARCH}.description`)}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="space-y-space-lg">
            <div className="grid gap-space-md sm:grid-cols-[2fr_1fr]">
              <div className="space-y-space-xs">
                <Label htmlFor="gateway-search-provider">
                  {t(`${SEARCH}.provider`)}
                </Label>
                <Select
                  value={draft.provider || OFF}
                  disabled={pending}
                  onValueChange={(value) =>
                    change({
                      provider:
                        value === OFF ? '' : (value as GatewaySearchProvider),
                      apiKey: '',
                    })
                  }
                >
                  <SelectTrigger id="gateway-search-provider">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={OFF}>{t(`${SEARCH}.off`)}</SelectItem>
                    {SEARCH_PROVIDERS.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.needsAddress
                          ? `${item.label} · ${t(`${SEARCH}.selfHosted`)}`
                          : item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {provider ? (
                <div className="space-y-space-xs">
                  <Label htmlFor="gateway-search-results">
                    {t(`${SEARCH}.maxResults`)}
                  </Label>
                  <Input
                    id="gateway-search-results"
                    inputMode="numeric"
                    value={draft.maxResults}
                    maxLength={2}
                    disabled={pending}
                    onChange={(event) =>
                      change({ maxResults: event.target.value })
                    }
                  />
                </div>
              ) : null}
            </div>

            {provider ? (
              <p className="text-xs text-fg-subtle">
                <a
                  href={provider.site}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-space-2xs text-accent-fg underline-offset-2 hover:underline"
                >
                  {t(`${SEARCH}.site`, { name: provider.label })}
                  <ExternalLink className="size-icon-xs" aria-hidden="true" />
                </a>
              </p>
            ) : (
              <p className="rounded-radius-md border border-dashed border-line px-space-md py-space-md text-sm text-fg-muted">
                {t(`${SEARCH}.offHint`)}
              </p>
            )}

            {provider?.needsKey ? (
              <div className="space-y-space-xs">
                <Label htmlFor="gateway-search-key">
                  {t(`${SEARCH}.apiKey`)}
                </Label>
                <Input
                  id="gateway-search-key"
                  type="password"
                  autoComplete="off"
                  className="font-mono"
                  value={draft.apiKey}
                  maxLength={512}
                  disabled={pending}
                  placeholder={t(
                    `${SEARCH}.${keyIsSaved(draft, saved) ? 'apiKeySaved' : 'apiKeyPlaceholder'}`,
                  )}
                  onChange={(event) => change({ apiKey: event.target.value })}
                />
              </div>
            ) : null}

            {provider?.needsAddress ? (
              <div className="space-y-space-xs">
                <Label htmlFor="gateway-search-address">
                  {t(`${SEARCH}.address`)}
                </Label>
                <Input
                  id="gateway-search-address"
                  className="font-mono"
                  value={draft.address}
                  maxLength={512}
                  disabled={pending}
                  // i18n-ignore: example address, the same in every language
                  placeholder="http://searxng.internal:8080"
                  onChange={(event) => change({ address: event.target.value })}
                />
                <p className="text-xs text-fg-subtle">
                  {t(`${SEARCH}.addressHint`)}
                </p>
              </div>
            ) : null}

            {provider ? (
              <div className="space-y-space-sm rounded-radius-lg border border-line-subtle p-space-md">
                <Label htmlFor="gateway-search-query">
                  {t(`${SEARCH}.tryTitle`)}
                </Label>
                <div className="flex flex-wrap items-center gap-space-sm">
                  <Input
                    id="gateway-search-query"
                    className="min-w-48 flex-1"
                    value={query}
                    maxLength={200}
                    placeholder={t(`${SEARCH}.tryPlaceholder`)}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    loading={trial.isPending}
                    disabled={pending}
                    onClick={tryIt}
                  >
                    {t(`${SEARCH}.tryButton`)}
                  </Button>
                </div>
                <div aria-live="polite" data-testid="search-trial">
                  {outcome === null ? (
                    <p className="text-xs text-fg-subtle">
                      {t(`${SEARCH}.tryHint`)}
                    </p>
                  ) : outcome.ok ? (
                    <div className="space-y-space-xs">
                      <p className="text-sm text-success-fg">
                        {t(`${SEARCH}.tryOk`, {
                          count: outcome.results.length,
                          time: formatDuration(outcome.duration_ms),
                        })}
                      </p>
                      <ol className="flex flex-col gap-space-xs">
                        {outcome.results.map((hit) => (
                          <li key={hit.url} className="min-w-0 text-sm">
                            <span className="block truncate text-fg">
                              {hit.title || hit.url}
                            </span>
                            <span className="block truncate text-xs text-fg-subtle">
                              {hostOf(hit.url)}
                              {hit.date ? ` · ${hit.date}` : ''}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : (
                    <div role="alert" className="space-y-space-2xs">
                      <p className="text-sm text-danger-fg">
                        {t(
                          `${SEARCH}.tryFailed.${outcome.error_code === 'too_many_requests' ? 'rateLimited' : 'unavailable'}`,
                        )}
                      </p>
                      {outcome.detail ? (
                        <p className="font-mono text-xs break-words text-fg-subtle">
                          {outcome.detail}
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {errorKey ? (
              <p role="alert" className="text-sm text-danger-fg">
                {t(errorKey)}
              </p>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={close}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" loading={pending}>
              {t(`${PREFIX}.common.save`)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

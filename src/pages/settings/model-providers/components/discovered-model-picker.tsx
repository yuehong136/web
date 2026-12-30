import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  InstanceModelInput,
  ModelDiscoveryPage,
} from '@/api/llm-provider-types'
import { getCurrentLanguage } from '@/locales/i18n'
import { ModelCapabilities } from '@/components/models/model-capabilities'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Pencil } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { InstanceModelEditor } from './instance-model-editor'

interface Props {
  provider: string
  edits: ReadonlyMap<string, InstanceModelInput>
  edit: (draft: InstanceModelInput) => void
  page: ModelDiscoveryPage
  selected: ReadonlyMap<string, InstanceModelInput>
  pending: boolean
  changeSelection: (selection: Map<string, InstanceModelInput>) => void
  changePage: (number: number) => void
}

export function DiscoveredModelPicker({
  provider,
  edits,
  edit,
  page,
  selected,
  pending,
  changeSelection,
  changePage,
}: Props) {
  const { t } = useTranslation()
  const id = useId()
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLowerCase()
  const models = page.items
    .map((model) => ({ ...model, ...edits.get(model.model_name) }))
    .filter((model) =>
      `${model.display_name} ${model.model_name}`
        .toLowerCase()
        .includes(normalized),
    )
  const additions = models.filter((model) => !selected.has(model.model_name))
  return (
    <fieldset disabled={pending} className="flex flex-col gap-space-sm">
      <legend className="sr-only">{t('settings.models.discovery.find')}</legend>
      {(page.items.length > 10 || query) && (
        <Input
          type="search"
          aria-label={t('settings.models.discovery.searchPage')}
          placeholder={t('settings.models.discovery.searchPage')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      <div className="flex flex-wrap gap-space-sm">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!additions.length || selected.size + additions.length > 100}
          onClick={() => {
            const next = new Map(selected)
            for (const model of additions) next.set(model.model_name, model)
            changeSelection(next)
          }}
        >
          {t('settings.models.discovery.selectPage')}
        </Button>
      </div>
      {models.length ? (
        <ul className="max-h-96 overflow-auto rounded-radius-md border border-line">
          {models.map((model) => (
            <li
              key={model.model_name}
              className="flex items-start gap-space-xs border-b border-line-subtle p-space-sm last:border-0"
            >
              <Label
                htmlFor={`${id}-${encodeURIComponent(model.model_name)}`}
                className="flex min-w-0 flex-1 cursor-pointer items-start gap-space-sm leading-normal font-normal"
              >
                <Checkbox
                  id={`${id}-${encodeURIComponent(model.model_name)}`}
                  aria-label={model.display_name}
                  checked={selected.has(model.model_name)}
                  disabled={
                    !selected.has(model.model_name) && selected.size >= 100
                  }
                  onCheckedChange={(checked) => {
                    const next = new Map(selected)
                    if (checked === true) next.set(model.model_name, model)
                    else next.delete(model.model_name)
                    changeSelection(next)
                  }}
                />
                <span className="min-w-0 text-sm break-words">
                  <span className="block font-medium">
                    {model.display_name}
                  </span>
                  {model.display_name !== model.model_name && (
                    <span className="block text-xs text-fg-muted">
                      {model.model_name}
                    </span>
                  )}
                  <span className="flex flex-wrap items-center gap-space-xs text-xs text-fg-muted">
                    <ModelCapabilities
                      types={model.model_types}
                      tools={model.is_tools}
                    />
                    {edits.has(model.model_name) && (
                      <>
                        <span className="rounded-radius-md bg-accent-soft px-space-xs text-accent-fg">
                          {t('settings.models.sync.edited')}
                        </span>
                        {t('settings.models.sync.context', {
                          total: model.max_tokens
                            ? model.max_tokens.toLocaleString(
                                getCurrentLanguage(),
                              )
                            : '—',
                        })}
                      </>
                    )}
                  </span>
                  {model.features.includes('thinking') && (
                    <span className="block text-xs text-fg-muted">
                      {t('settings.models.discovery.thinking')}
                    </span>
                  )}
                </span>
              </Label>
              <EditCandidate provider={provider} model={model} edit={edit} />
            </li>
          ))}
        </ul>
      ) : (
        <output className="text-sm text-fg-muted">
          {t('common.noResults')}
        </output>
      )}
      {page.total > page.page_size && (
        <nav
          aria-label={t('settings.models.discovery.pagination')}
          className="flex items-center justify-between gap-space-sm"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page.page <= 1}
            onClick={() => changePage(page.page - 1)}
          >
            {t('settings.models.discovery.previous')}
          </Button>
          <span className="text-sm text-fg-muted">
            {page.page} / {Math.ceil(page.total / page.page_size)}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page.page * page.page_size >= page.total}
            onClick={() => changePage(page.page + 1)}
          >
            {t('common.next')}
          </Button>
        </nav>
      )}
    </fieldset>
  )
}

export function EditCandidate({
  provider,
  model,
  edit,
}: Pick<Props, 'provider' | 'edit'> & { model: InstanceModelInput }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const title = t('settings.models.discovery.edit', { name: model.model_name })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={title}
          title={title}
        >
          <Pencil aria-hidden className="size-icon-sm" />
        </Button>
      </DialogTrigger>
      {open && (
        <DialogContent size="md" modal>
          <DialogHeader>
            <DialogTitle className="break-all">{title}</DialogTitle>
          </DialogHeader>
          <InstanceModelEditor
            provider={provider}
            draft={model}
            submitLabel={t('common.save')}
            onCancel={() => setOpen(false)}
            onSubmit={(draft) => {
              edit(draft)
              setOpen(false)
            }}
          />
        </DialogContent>
      )}
    </Dialog>
  )
}

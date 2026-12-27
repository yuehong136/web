import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CircleAlert } from 'lucide-react'
import { KnowledgeBaseSelector } from '@/components/knowledge/KnowledgeBaseSelector'
import { CreateDialog } from '@/components/patterns/create-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ROUTES } from '@/constants'
import { useCreateSearch } from '@/hooks/use-search-request'
import { toast } from '@/lib/toast'
import { DEFAULT_SEARCH_CONFIG } from '../constants'

const NO_KNOWLEDGE_BASES: never[] = []

/** Names a search app and says where it searches; opens it once created. */
export function CreateSearchForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const id = useId()
  const { createSearch, isLoading } = useCreateSearch()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [kbIds, setKbIds] = useState<string[]>([])
  // Problems show from the first attempt on, and go as they are put right.
  const [tried, setTried] = useState(false)
  const [failed, setFailed] = useState(false)
  const nameMissing = tried && !name.trim()
  const knowledgeMissing = tried && !kbIds.length

  const submit = async () => {
    setTried(true)
    setFailed(false)
    if (!name.trim() || !kbIds.length) return
    try {
      const result = await createSearch({
        name: name.trim(),
        description: description.trim() || undefined,
        search_config: {
          ...DEFAULT_SEARCH_CONFIG,
          kb_ids: kbIds,
          rerank_id: '',
          web_search: false,
          query_mindmap: false,
          cross_languages: [],
          meta_data_filter: {
            method: 'disabled',
            logic: 'and',
            semi_auto: [],
            manual: [],
          },
        },
      })
      toast.success(t('searchPage.feedback.createSuccess'))
      onClose()
      navigate(`${ROUTES.SEARCH}/${result.search_id}`)
    } catch {
      setFailed(true)
    }
  }

  return (
    <CreateDialog
      onClose={onClose}
      title={t('searchPage.createDialog.title')}
      description={t('searchPage.createDialog.description')}
      submitLabel={t('searchPage.createDialog.submit')}
      pending={isLoading}
      onSubmit={() => void submit()}
      error={failed ? t('searchPage.feedback.createFailed') : undefined}
    >
      <Input
        label={t('searchPage.createDialog.name')}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t('searchPage.createDialog.namePlaceholder')}
        error={nameMissing ? t('searchPage.feedback.nameRequired') : undefined}
      />
      <div className="flex flex-col gap-space-xs">
        <Label htmlFor={`${id}-knowledge`}>
          {t('searchPage.createDialog.knowledge')}
        </Label>
        <KnowledgeBaseSelector
          id={`${id}-knowledge`}
          showLabel={false}
          aria-label={t('searchPage.createDialog.knowledge')}
          aria-invalid={knowledgeMissing || undefined}
          aria-describedby={`${id}-hint`}
          knowledgeBases={NO_KNOWLEDGE_BASES}
          selectedIds={kbIds}
          onChange={setKbIds}
          disabled={isLoading}
          placeholder={t('searchPage.createDialog.knowledgePlaceholder')}
          emptyText={t('searchPage.createDialog.knowledgeEmpty')}
        />
        {knowledgeMissing ? (
          <p
            id={`${id}-hint`}
            className="flex items-center gap-space-xs text-sm text-danger-fg"
          >
            <CircleAlert className="size-icon-sm" aria-hidden="true" />
            {t('searchPage.feedback.knowledgeRequired')}
          </p>
        ) : (
          <p id={`${id}-hint`} className="text-sm text-fg-subtle">
            {t('searchPage.createDialog.knowledgeHint')}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-space-xs">
        <Label htmlFor={`${id}-description`}>
          {t('searchPage.createDialog.descriptionLabel')}
        </Label>
        <Textarea
          id={`${id}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t('searchPage.createDialog.descriptionPlaceholder')}
          rows={3}
        />
      </div>
    </CreateDialog>
  )
}

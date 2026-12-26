import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Code2,
  FormInput,
  PlugZap,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Sparkles,
  Square,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { documentAPI } from '@/api/document'
import { useDefaultModelReference } from '@/hooks/use-model-provider-request'
import { useModelIdentity } from '@/components/models/model-identity'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { toast } from '@/lib/toast'
import { useStructuredAIFill } from './use-structured-ai-fill'
import { AIFillStatus } from './ai-fill-status'
import { DataInputSettingsDialog } from './data-input-settings-dialog'
import { FieldRow } from './field-row'
import { FillJson } from './fill-json'
import { isFilled } from './merge-ai-fields'
import type { FillForm } from './use-fill-form'
import type { FillSettings } from './use-fill-settings'

interface DataInputProps {
  /** Kept by the page, so that coming back from the result keeps them. */
  form: FillForm
  settings: FillSettings
  processedFile: string
  originalFileName?: string
  /** The field being typed in, for the preview beside the form. */
  activeField: string | null
  onActiveFieldChange: (field: string | null) => void
  onDataFilled: (fileData: string) => void
  onBackToUpload: () => void
  isLoading: boolean
  setIsLoading: (loading: boolean) => void
}

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/** The model that would answer, with its provider logo. */
const FillModel = ({
  reference,
  isDefault,
}: {
  reference: string
  isDefault: boolean
}) => {
  const { t } = useTranslation()
  const identity = useModelIdentity({ reference: reference || undefined })
  if (!reference)
    return (
      <span className="text-fg-subtle">
        {t('aiTools.autoFill.fill.noModel')}
      </span>
    )
  return (
    <span className="inline-flex min-w-0 items-center gap-space-xs font-medium text-fg">
      {identity.provider ? (
        <ProviderLogo provider={identity.provider} size="xs" />
      ) : null}
      <span className="truncate">{identity.label ?? reference}</span>
      {isDefault ? (
        <span className="shrink-0 font-normal text-fg-subtle">
          {t('aiTools.autoFill.fill.defaultModel')}
        </span>
      ) : null}
    </span>
  )
}

/** Step 2: fill the placeholders by hand, as JSON, or with AI. */
const DataInput: React.FC<DataInputProps> = ({
  form,
  settings,
  processedFile,
  originalFileName,
  activeField,
  onActiveFieldChange,
  onDataFilled,
  onBackToUpload,
  isLoading,
  setIsLoading,
}) => {
  const { t } = useTranslation()
  const { llmConfig, mcpConfig, promptConfig, userInputMode, uploadedFiles } =
    settings
  const [activeTab, setActiveTab] = useState<'form' | 'json'>('form')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [searchKey, setSearchKey] = useState('')
  const [showOnlyEmpty, setShowOnlyEmpty] = useState(false)
  const [notice, setNotice] = useState<'stopped' | 'undone' | null>(null)
  const aiButton = useRef<HTMLButtonElement>(null)
  const { aiFilling, aiRawOutput, fill, stop } =
    useStructuredAIFill(setIsLoading)
  const generating = isLoading && !aiFilling
  /** The document being generated. Whoever goes back gives it up. */
  const generation = useRef<object | null>(null)
  useEffect(
    () => () => {
      if (generation.current) setIsLoading(false)
      generation.current = null
    },
    [setIsLoading],
  )

  const defaultModel = useDefaultModelReference('chat')
  const model = llmConfig.llm_name || defaultModel.reference

  const { keys, fields, filledCount } = form
  const filteredKeys = keys.filter((key) => {
    const hit =
      !searchKey || key.toLowerCase().includes(searchKey.toLowerCase())
    // The field being typed in stays, it is no longer empty after one letter.
    return showOnlyEmpty
      ? hit && (key === activeField || !isFilled(fields[key].value))
      : hit
  })

  /** Neither AI nor the document can work with JSON that does not parse. */
  const jsonNeedsFixing = () => {
    if (!form.jsonInvalid) return false
    setActiveTab('json')
    toast.error(t('aiTools.autoFill.fill.jsonInvalid'))
    return true
  }

  /** The supplement the model sees: typed text, or the attached files. */
  const supplement = () => {
    const files = uploadedFiles
      .filter((file) => file.content)
      .map((file) =>
        t('aiTools.autoFill.prompt.file', {
          name: file.name,
          content: file.content,
        }),
      )
    const parts =
      userInputMode === 'file' ? files : [promptConfig.userInput.trim()]
    return (
      parts.filter(Boolean).join('\n\n') || t('aiTools.autoFill.prompt.none')
    )
  }

  const handleAIFill = async () => {
    if (jsonNeedsFixing()) return
    if (!model) {
      toast.error(t('aiTools.autoFill.fill.chooseModel'))
      setSettingsOpen(true)
      return
    }
    setNotice(null)
    const answer = await fill({
      prompt: (
        promptConfig.systemPrompt || t('aiTools.autoFill.prompt.system')
      ).trim(),
      messages: [
        {
          role: 'user' as const,
          content: t('aiTools.autoFill.prompt.user', {
            template: JSON.stringify(form.values, null, 2),
            input: supplement(),
          }),
        },
      ],
      llm_name: model,
      stream: true,
      gen_conf: {
        ...(llmConfig.temperature !== undefined
          ? { temperature: llmConfig.temperature }
          : {}),
        ...(llmConfig.max_tokens ? { max_tokens: llmConfig.max_tokens } : {}),
      },
      mcp_ids: mcpConfig.mcp_ids,
      mcp_timeout: mcpConfig.mcp_timeout,
      verbose_tool_use: mcpConfig.verbose_tool_use,
      files: [],
      structured_output: mcpConfig.mcp_ids.length > 0,
      delta_stream: true,
    })
    if (answer) form.applyAI(answer)
  }

  const stopAIFill = () => {
    stop()
    setNotice('stopped')
  }

  const undoAIFill = () => {
    form.undoAI()
    setNotice('undone')
    aiButton.current?.focus()
  }

  const resetForm = () => {
    const restore = form.clear()
    setNotice(null)
    toast.success(t('aiTools.autoFill.fill.resetDone'), {
      action: { label: t('aiTools.autoFill.fill.resetUndo'), onClick: restore },
    })
  }

  const fillDocument = async () => {
    if (jsonNeedsFixing()) return
    if (!processedFile) {
      toast.error(t('aiTools.autoFill.fill.missingFile'))
      return
    }
    const current = {}
    generation.current = current
    setIsLoading(true)
    try {
      const bytes = Uint8Array.from(atob(processedFile.trim()), (char) =>
        char.charCodeAt(0),
      )
      const upload = new File([bytes], originalFileName || 'document.docx', {
        type: DOCX_MIME,
      })
      const response = await documentAPI.fillDocx(upload, form.data)
      if (generation.current !== current) return
      onDataFilled(response.file)
      toast.success(t('aiTools.autoFill.fill.generated'))
    } catch (error) {
      if (generation.current !== current) return
      console.error(error)
      toast.error(t('aiTools.autoFill.fill.generateFailed'))
    } finally {
      if (generation.current === current) {
        generation.current = null
        setIsLoading(false)
      }
    }
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex items-center gap-space-sm">
          <Button variant="ghost" size="sm" onClick={onBackToUpload}>
            <ArrowLeft aria-hidden="true" />
            {t('aiTools.autoFill.fill.back')}
          </Button>
          <span className="text-sm text-fg-muted tabular-nums">
            {t('aiTools.autoFill.fill.filled', {
              filled: filledCount,
              total: keys.length,
            })}
          </span>
        </div>
        <div className="flex items-center gap-space-xs">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={resetForm}
            aria-label={t('aiTools.autoFill.fill.reset')}
          >
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 aria-hidden="true" />
            {t('aiTools.autoFill.fill.settings')}
          </Button>
          {/* One button for both, so that focus stays where it was. */}
          <Button
            ref={aiButton}
            variant="outline"
            size="sm"
            onClick={aiFilling ? stopAIFill : handleAIFill}
            disabled={
              generating ||
              keys.length === 0 ||
              (!model && defaultModel.isPending)
            }
          >
            {aiFilling ? (
              <Square className="fill-current" aria-hidden="true" />
            ) : (
              <Sparkles aria-hidden="true" className="text-ai-to" />
            )}
            {aiFilling
              ? t('aiTools.autoFill.fill.stop')
              : t('aiTools.autoFill.fill.aiFill')}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-space-md gap-y-space-xs text-sm">
        <p className="flex min-w-0 items-center gap-space-xs">
          <span className="text-fg-muted">
            {t('aiTools.autoFill.fill.model')}
          </span>
          <FillModel reference={model} isDefault={!llmConfig.llm_name} />
        </p>
        {mcpConfig.mcp_ids.length > 0 ? (
          <p className="flex items-center gap-space-xs text-fg-muted">
            <PlugZap className="size-icon-xs" aria-hidden="true" />
            {t('aiTools.autoFill.fill.mcpCount', {
              count: mcpConfig.mcp_ids.length,
            })}
          </p>
        ) : null}
      </div>

      <AIFillStatus
        filling={aiFilling ? keys.length : null}
        outcome={form.outcome}
        notice={form.nothingFromAI ? 'outcomeNone' : notice}
        onUndo={undoAIFill}
      />

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as 'form' | 'json')}
      >
        <div className="mb-space-base flex flex-wrap items-center justify-between gap-space-sm">
          <TabsList>
            <TabsTrigger value="form">
              <FormInput aria-hidden="true" />
              {t('aiTools.autoFill.fill.tabs.form')}
            </TabsTrigger>
            <TabsTrigger value="json">
              <Code2 aria-hidden="true" />
              {t('aiTools.autoFill.fill.tabs.json')}
            </TabsTrigger>
          </TabsList>
          {activeTab === 'form' ? (
            <div className="flex items-center gap-space-sm">
              <Input
                value={searchKey}
                onChange={(event) => setSearchKey(event.target.value)}
                placeholder={t('aiTools.autoFill.fill.searchFields')}
                aria-label={t('aiTools.autoFill.fill.searchFields')}
                inputSize="sm"
                leftIcon={<Search className="size-icon-sm" />}
                className="w-40"
              />
              <label className="flex cursor-pointer items-center gap-space-xs text-sm text-fg-muted">
                <Switch
                  checked={showOnlyEmpty}
                  onCheckedChange={setShowOnlyEmpty}
                />
                {t('aiTools.autoFill.fill.onlyEmpty')}
              </label>
            </div>
          ) : null}
        </div>

        <TabsContent value="form" className="mt-0">
          {keys.length === 0 || filteredKeys.length === 0 ? (
            <p className="py-space-2xl text-center text-sm text-fg-muted">
              {keys.length === 0
                ? t('aiTools.autoFill.fill.noPlaceholders')
                : t('aiTools.autoFill.fill.noMatches')}
            </p>
          ) : (
            <div className="grid gap-space-base sm:grid-cols-2">
              {filteredKeys.map((key) => (
                <FieldRow
                  key={key}
                  name={key}
                  field={fields[key]}
                  onChange={(value) => form.edit(key, value)}
                  onTake={() => form.takeSuggestion(key)}
                  onDismiss={() => form.dismissSuggestion(key)}
                  onActiveChange={(active) =>
                    onActiveFieldChange(active ? key : null)
                  }
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="json" className="mt-0 flex flex-col gap-space-base">
          <FillJson
            value={form.json}
            onChange={form.editJson}
            invalid={form.jsonInvalid}
            aiOutput={aiRawOutput}
            aiFilling={aiFilling}
          />
        </TabsContent>
      </Tabs>

      <div className="flex justify-end border-t border-line-subtle pt-space-base">
        <Button
          onClick={fillDocument}
          disabled={isLoading || keys.length === 0}
          size="lg"
        >
          {generating ? <Spinner size="sm" /> : <Save aria-hidden="true" />}
          {generating
            ? t('aiTools.autoFill.fill.generating')
            : t('aiTools.autoFill.fill.generate')}
        </Button>
      </div>

      <DataInputSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
        defaultModel={defaultModel.reference}
      />
    </div>
  )
}

export default DataInput

import { useId, useState, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { compilationAPI } from '@/api/knowledge-compilation'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { wikiMode } from '@/api/knowledge-templates'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Feedback } from './common'

type Config = Record<string, unknown>

export type WikiLayout = { enabled: boolean; instruction: string; page: string }

function readLayout(config: Config): WikiLayout {
  const page = typeof config.example === 'string' ? config.example : ''
  const instruction =
    typeof config.instruction === 'string' ? config.instruction : ''
  return { enabled: !!(instruction.trim() || page.trim()), instruction, page }
}

export function WikiPreset({
  config,
  originalMode,
  update,
  draft,
  changeDraft,
}: {
  config: Config
  originalMode?: ReturnType<typeof wikiMode>
  draft?: WikiLayout
  changeDraft: (value: WikiLayout) => void
  update: (value: Config) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const example = useRef<HTMLTextAreaElement>(null)
  const [selection, select] = useState('')
  const [undo, setUndo] = useState<WikiLayout>()
  const layout = draft ?? readLayout(config)
  const mode = wikiMode(config)
  const changed = originalMode && mode !== originalMode
  const change = (next: WikiLayout) => {
    changeDraft(next)
    update({
      ...config,
      instruction: next.enabled ? next.instruction : '',
      example: next.enabled ? next.page : '',
    })
  }
  const presets = useQuery({
    queryKey: compilationKeys.wikiPresets(),
    queryFn: compilationAPI.wikiPresets,
    retry: false,
  })
  const items = presets.data ?? []
  const topics = [...new Set(items.map((item) => item.topic))]
  const preset = items.find((item) => item.id === selection)

  return (
    <div className="grid min-w-0 gap-space-sm">
      <section className="grid min-w-0 gap-space-xs border-b border-line pb-space-md">
        <h3 id={id + '-mode'} className="text-sm font-medium text-fg">
          {t('knowledge.compilation.wikiMode')}
        </h3>
        <RadioGroup
          aria-labelledby={id + '-mode'}
          value={mode}
          onValueChange={(mode) => update({ ...config, mode })}
          className="sm:grid-cols-2"
        >
          {(['entity', 'topic'] as const).map((value) => (
            <Label
              key={value}
              className={
                'flex min-w-0 cursor-pointer items-start gap-space-sm rounded-radius-md border p-space-sm transition-colors ' +
                (mode === value
                  ? 'border-line-focus bg-sunken'
                  : 'border-line hover:bg-canvas')
              }
            >
              <RadioGroupItem
                value={value}
                aria-label={t('knowledge.compilation.wikiModes.' + value)}
                aria-describedby={id + '-' + value}
                className="mt-0.5"
              />
              <span className="grid min-w-0 gap-space-2xs">
                <span className="text-sm font-medium text-fg">
                  {t('knowledge.compilation.wikiModes.' + value)}
                </span>
                <span
                  id={id + '-' + value}
                  className="text-xs leading-relaxed font-normal text-fg-muted"
                >
                  {t('knowledge.compilation.wikiModes.' + value + 'Note')}
                </span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {changed && (
          <p role="status" className="text-xs leading-relaxed text-fg-muted">
            {t('knowledge.compilation.wikiModeRebuild')}
          </p>
        )}
      </section>
      <Feedback error={presets.error} retry={() => void presets.refetch()} />
      {presets.isPending && <output>{t('knowledge.common.loading')}</output>}
      {items.length > 0 && (
        <>
          <Label htmlFor={id}>{t('knowledge.compilation.preset')}</Label>
          <Select value={selection} onValueChange={select}>
            <SelectTrigger id={id}>
              <SelectValue
                placeholder={t('knowledge.compilation.browsePresets')}
              />
            </SelectTrigger>
            <SelectContent>
              {topics.map((topic) => (
                <SelectGroup key={topic}>
                  <SelectLabel>
                    {t('knowledge.compilation.topics.' + topic, {
                      defaultValue:
                        topic || t('knowledge.compilation.artifact'),
                    })}
                  </SelectLabel>
                  {items
                    .filter((item) => item.topic === topic)
                    .map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {t('knowledge.compilation.presets.' + item.id, {
                          defaultValue: item.id,
                        })}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          {preset && (
            <div className="grid min-w-0 gap-space-sm">
              <Textarea
                readOnly
                aria-label={t('knowledge.compilation.browsePresets')}
                className="h-36 resize-y text-xs"
                value={
                  preset.instruction.trim() + '\n\n' + preset.example.trim()
                }
              />
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setUndo(layout)
                    change({
                      enabled: true,
                      instruction: preset.instruction,
                      page: preset.example,
                    })
                    select('')
                    requestAnimationFrame(() => example.current?.focus())
                  }}
                >
                  {t('knowledge.compilation.applyPreset')}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      {undo && (
        <div className="flex flex-wrap items-center gap-space-sm">
          <output>{t('knowledge.compilation.presetApplied')}</output>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              change(undo)
              setUndo(undefined)
            }}
          >
            {t('knowledge.compilation.undoPreset')}
          </Button>
        </div>
      )}
      <Label htmlFor={id + '-use'} className="flex items-center gap-space-sm">
        <Checkbox
          id={id + '-use'}
          checked={layout.enabled}
          onCheckedChange={(enabled) =>
            change({ ...layout, enabled: enabled === true })
          }
        />
        {t('knowledge.compilation.useLayout')}
      </Label>
      <Label htmlFor={id + '-instruction'}>
        {t('knowledge.compilation.instruction')}
      </Label>
      <Textarea
        id={id + '-instruction'}
        rows={8}
        className="resize-y leading-relaxed"
        disabled={!layout.enabled}
        value={layout.instruction}
        onChange={(event) => {
          setUndo(undefined)
          change({ ...layout, instruction: event.target.value })
        }}
      />
      <Label htmlFor={id + '-example'}>
        {t('knowledge.compilation.example')}
      </Label>
      <Textarea
        ref={example}
        id={id + '-example'}
        className="min-h-40 resize-y font-mono text-xs leading-relaxed"
        value={layout.page}
        disabled={!layout.enabled}
        onChange={(event) => {
          setUndo(undefined)
          change({ ...layout, page: event.target.value })
        }}
      />
      <Label htmlFor={id + '-rules'}>{t('knowledge.compilation.rules')}</Label>
      <Textarea
        id={id + '-rules'}
        maxLength={4096}
        className="resize-y"
        value={
          typeof config.global_rules === 'string' ? config.global_rules : ''
        }
        onChange={(event) => {
          setUndo(undefined)
          update({ ...config, global_rules: event.target.value })
        }}
      />
    </div>
  )
}

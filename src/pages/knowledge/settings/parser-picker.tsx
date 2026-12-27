import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormContext } from 'react-hook-form'
import { ChevronDown } from 'lucide-react'
import { stackedLabelClass } from '@/components/forms/stacked-field'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { FormField, FormItem, FormMessage } from '@/components/ui/form'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { prefersLessData, whenSettled } from '@/lib/idle'
import { DocumentParserType } from '@/types/document-parser'
import { ParserArt } from './parser-art'
import './parser-picker.css'

const ParserExamples = lazyPanel(async () => ({
  default: (await import('./ParserVisualizationPanel'))
    .ParserVisualizationPanel,
}))
const preloadExamples = () => void ParserExamples.preload()

/** The most common kinds of documents first. */
const PARSERS = [
  DocumentParserType.Naive,
  DocumentParserType.Paper,
  DocumentParserType.Presentation,
  DocumentParserType.Table,
  DocumentParserType.Qa,
  DocumentParserType.Book,
  DocumentParserType.Manual,
  DocumentParserType.Laws,
  DocumentParserType.Resume,
  DocumentParserType.Picture,
  DocumentParserType.Audio,
  DocumentParserType.Email,
  DocumentParserType.One,
  DocumentParserType.KnowledgeGraph,
  DocumentParserType.Tag,
] as const

const isListed = (parser: string): parser is DocumentParserType =>
  (PARSERS as readonly string[]).includes(parser)

/** Chooses a chunk method by what the documents are and how it cuts them. */
export function ParserPicker() {
  const { t } = useTranslation()
  const id = useId()
  const { control } = useFormContext()
  return (
    <FormField
      control={control}
      name="parser_id"
      render={({ field }) => (
        <FormItem className="space-y-space-sm">
          <div className="space-y-space-2xs">
            <p id={`${id}-label`} className={stackedLabelClass}>
              {t('knowledge.settings.fields.chunkMethod')}
            </p>
            <p id={`${id}-hint`} className="text-xs text-fg-subtle">
              {t('knowledge.settings.fields.chunkMethodHint')}
            </p>
          </div>
          <RadioGroup
            ref={field.ref}
            aria-labelledby={`${id}-label`}
            aria-describedby={`${id}-hint`}
            value={field.value}
            onValueChange={field.onChange}
            className="parser-cards"
          >
            {PARSERS.map((parser) => (
              <ParserCard key={parser} parser={parser} />
            ))}
          </RadioGroup>
          {field.value && !isListed(field.value) ? (
            <p className="text-xs text-fg-muted">
              {t('knowledge.settings.parsers.unlisted', { name: field.value })}
            </p>
          ) : null}
          <FormMessage />
          {isListed(field.value) ? (
            <ParserDetails parser={field.value} />
          ) : null}
        </FormItem>
      )}
    />
  )
}

function ParserCard({ parser }: { parser: DocumentParserType }) {
  const { t } = useTranslation()
  const id = useId()
  const kind = t(`knowledge.settings.parsers.${parser}.kind`)
  const name = t(`knowledge.documents.parserNames.${parser}`)
  return (
    <label htmlFor={id} className="parser-card">
      <RadioGroupItem
        id={id}
        value={parser}
        aria-labelledby={`${id}-kind ${id}-name`}
        aria-describedby={`${id}-cut`}
        className="sr-only"
      />
      <ParserArt parser={parser} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-space-xs">
          <span id={`${id}-kind`} className="text-sm font-medium text-fg">
            {kind}
          </span>
          {name !== kind && (
            <span
              id={`${id}-name`}
              data-method=""
              className="text-xs text-fg-subtle"
            >
              {name}
            </span>
          )}
        </span>
        <span id={`${id}-cut`} className="block text-xs text-fg-muted">
          {t(`knowledge.settings.parsers.${parser}.cut`)}
        </span>
      </span>
    </label>
  )
}

/** The files the chosen method takes, and the rest about it on request. */
function ParserDetails({ parser }: { parser: DocumentParserType }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  useEffect(
    () =>
      whenSettled(() => {
        if (!prefersLessData()) preloadExamples()
      }),
    [],
  )
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <p className="inline text-xs leading-relaxed text-fg-subtle">
        {t('knowledge.settings.parserDescription.supportedFormats')}
        {t(
          `knowledge.settings.parserDescription.details.${parser}.supportedFormats`,
        )}
      </p>{' '}
      <CollapsibleTrigger
        type="button"
        onPointerEnter={preloadExamples}
        onFocus={preloadExamples}
        className="group inline-flex items-center gap-space-2xs rounded-radius-sm text-xs leading-relaxed font-medium text-fg-muted focus-ring transition-colors hover:text-fg"
      >
        {t('knowledge.settings.parserDescription.examples')}
        <ChevronDown
          aria-hidden="true"
          className="size-3 transition-transform duration-(--motion-panel) group-data-panel-open:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-space-sm">
        <ParserExamples selectedParser={parser} />
      </CollapsibleContent>
    </Collapsible>
  )
}

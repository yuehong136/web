import { useEffect, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormContext } from 'react-hook-form'
import { ChevronDown } from 'lucide-react'
import { stackedLabelClass } from '@/components/forms/stacked-field'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { FormField, FormItem, FormMessage } from '@/components/ui/form'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import type { useBuiltinParsers } from '@/hooks/use-builtin-parsers'
import { prefersLessData, whenSettled } from '@/lib/idle'
import { DocumentParserType, isBuiltinParser } from '@/types/document-parser'
import { ParserArt } from './parser-art'
import './parser-picker.css'

const ParserExamples = lazyPanel(async () => ({
  default: (await import('./ParserVisualizationPanel'))
    .ParserVisualizationPanel,
}))
const preloadExamples = () => void ParserExamples.preload()

/** The most common kinds of documents first, unless the workspace orders them. */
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
  // These two names still appear on historical datasets.
  DocumentParserType.KnowledgeGraph,
  DocumentParserType.Tag,
] as const

type Offered = { value: DocumentParserType; label: string; disabled: boolean }

const isKnown = (parser: string): parser is DocumentParserType =>
  (PARSERS as readonly string[]).includes(parser)

/** The cards in order. The order of the service counts once somebody set one. */
function arrange(offered: readonly Offered[]) {
  const standard = Object.values(DocumentParserType).filter((parser) =>
    offered.some(({ value }) => value === parser),
  )
  if (offered.some(({ value }, index) => value !== standard[index]))
    return offered
  return offered.toSorted(
    (a, b) => PARSERS.indexOf(a.value) - PARSERS.indexOf(b.value),
  )
}

/**
 * Chooses a chunk method by what the documents are and how it cuts them, out
 * of those the workspace offers. One that is stored but no longer offered is
 * kept and named until another one is chosen.
 */
export function ParserPicker({
  parsers,
  disabled,
}: {
  parsers: ReturnType<typeof useBuiltinParsers>
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const { control } = useFormContext()
  const offered = arrange(
    parsers.options.filter(({ value }) => isBuiltinParser(value)),
  )
  const nameOf = (parser: string) =>
    offered.find(({ value }) => value === parser)?.label ??
    (isKnown(parser) ? t(`knowledge.documents.parserNames.${parser}`) : parser)
  /** While the list is loading its place is kept, without it only the choice. */
  const cardsFor = (chosen: string) =>
    parsers.loading
      ? PARSERS.filter((parser) => isBuiltinParser(parser))
      : parsers.failed && isKnown(chosen)
        ? [chosen]
        : offered.map(({ value }) => value)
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
            aria-busy={parsers.loading}
            disabled={disabled || parsers.loading}
            onValueChange={field.onChange}
            className="parser-cards"
          >
            {cardsFor(field.value).map((parser) => (
              <ParserCard
                key={parser}
                parser={parser}
                name={nameOf(parser)}
                unavailable={
                  offered.find(({ value }) => value === parser)?.disabled
                }
              />
            ))}
          </RadioGroup>
          <ParserNotice parsers={parsers} disabled={disabled}>
            {field.value && !parsers.available(field.value)
              ? t('knowledge.settings.parsers.unlisted', {
                  name: nameOf(field.value),
                })
              : null}
          </ParserNotice>
          <FormMessage />
          {isKnown(field.value) ? <ParserDetails parser={field.value} /> : null}
        </FormItem>
      )}
    />
  )
}

/** Why there is nothing to choose from, or what is said of the choice made. */
function ParserNotice({
  parsers,
  disabled,
  children,
}: {
  parsers: ReturnType<typeof useBuiltinParsers>
  disabled?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  if (parsers.loading) return null
  const problem = parsers.failed
    ? 'methodsFailed'
    : parsers.options.length
      ? null
      : 'parserEmpty'
  if (!problem)
    return children ? <p className="text-xs text-fg-muted">{children}</p> : null
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-space-sm text-sm text-danger-fg"
    >
      {t(`knowledge.documents.chunkMethodModal.${problem}`)}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={parsers.retry}
      >
        {t('common.retry')}
      </Button>
    </div>
  )
}

function ParserCard({
  parser,
  name,
  unavailable,
}: {
  parser: DocumentParserType
  /** As the workspace calls it. */
  name: string
  /** The engine cannot run it at the moment. */
  unavailable?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const kind = t(`knowledge.settings.parsers.${parser}.kind`)
  return (
    <label
      htmlFor={id}
      data-unavailable={unavailable || undefined}
      className="parser-card"
    >
      <RadioGroupItem
        id={id}
        value={parser}
        disabled={unavailable}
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

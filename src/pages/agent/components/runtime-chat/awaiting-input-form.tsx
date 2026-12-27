import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Textarea } from '@/components/ui/textarea'
import { isEditableKeyboardTarget } from '@/lib/commands/keyboard'
import { BeginQueryType } from '../../constant'
import { FileUploadDirectUpload } from '../../debug-content/uploader'
import type { BeginQuery } from '../../types'
import {
  sentAnswers,
  unsentAnswers,
  type UnsentAnswers,
} from './awaiting-answers'
import {
  NOT_A_NUMBER,
  openValue,
  readAnswer,
  toQuestion,
  type Problem,
  type Question,
} from './awaiting-questions'
import './awaiting-input-form.css'

const PROBLEM_KEYS: Record<Problem, string> = {
  required: 'agent.runtimePanel.inputForm.required',
  notChosen: 'agent.runtimePanel.inputForm.notChosen',
  notNumber: 'agent.runtimePanel.inputForm.notNumber',
  notInteger: 'agent.runtimePanel.inputForm.notInteger',
  json: 'flow.jsonInputError',
}

const questionIndex = (target: EventTarget | null) => {
  const question =
    target instanceof Element && target.closest<HTMLElement>('[data-question]')
  return question ? Number(question.dataset.question) : undefined
}

/** What was filled in before the panel closed, or nothing yet. */
const keptAnswers = (inputs: BeginQuery[], questions: Question[]) => {
  const kept =
    unsentAnswers.get(inputs) ?? createStore<UnsentAnswers>(() => ({}))
  // The browser lets go of text that is no number: the field is empty again.
  for (const { kind, input } of questions)
    if (kind === 'number' && kept.getState()[input.key] === NOT_A_NUMBER)
      kept.setState({ [input.key]: '' })
  return kept
}

/**
 * What a paused run asks of its reader. Nothing is filled in that the server
 * did not send, and a question that counts as something when it is left open
 * says so next to its name.
 */
export function AwaitingInputForm({
  canvasId,
  inputs,
  loading,
  onSubmit,
}: {
  canvasId: string
  inputs: BeginQuery[]
  loading: boolean
  onSubmit: (values: BeginQuery[]) => void | Promise<void>
}) {
  const { t } = useTranslation()
  const form = useRef<HTMLFormElement>(null)
  const questions = useMemo(() => inputs.map(toQuestion), [inputs])
  // By key: reading the history again brings the same questions anew.
  const [unsent] = useState(() => keptAnswers(inputs, questions))
  useEffect(() => {
    unsentAnswers.set(inputs, unsent)
  }, [inputs, unsent])
  const drafts = useStore(unsent)
  const [checked, setChecked] = useState(false)
  const [focused, setFocused] = useState<number>()

  const draftOf = ({ input, initial }: Question) =>
    input.key in drafts ? drafts[input.key] : initial
  const answer = ({ input }: Question, draft: unknown) =>
    unsent.setState({ [input.key]: draft })
  const answers = questions.map((question) =>
    readAnswer(question, draftOf(question)),
  )
  const retired = questions.some(({ kind }) => kind === 'retired')
  const open = answers.filter((result) => 'problem' in result).length

  // The number keys answer the question at hand, or the first one left.
  const pending = questions.findIndex(
    (question) => question.kind === 'cards' && draftOf(question) === undefined,
  )
  const keyed = focused ?? pending

  const controls = (index: number, selector: string) =>
    form.current?.querySelectorAll<HTMLElement>(
      `[data-question="${index}"] :is(${selector})`,
    ) ?? []

  const pick = useEffectEvent((event: KeyboardEvent) => {
    const { target, key } = event
    const box = form.current
    if (
      loading ||
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      !/^[1-9]$/.test(key) ||
      !box ||
      !(target instanceof Element) ||
      isEditableKeyboardTarget(target) ||
      // Only from the page around the form: not from a menu, the canvas or a
      // dialog in front of it, and not while a panel hides the form.
      !(box.contains(target) || target.contains(box)) ||
      box.checkVisibility?.({ visibilityProperty: true }) === false
    )
      return
    const index = questionIndex(target) ?? pending
    const question = questions[index]
    const choice = Number(key) - 1
    if (question?.kind !== 'cards' || !question.choices[choice]) return
    event.preventDefault()
    answer(question, choice)
    controls(index, '[role=radio]')[choice]?.focus()
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => pick(event)
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (loading || retired) return
    const first = answers.findIndex((result) => 'problem' in result)
    if (first >= 0) {
      setChecked(true)
      controls(
        first,
        '[role=radio], input:not([type=file], [aria-hidden]), textarea, button',
      )[0]?.focus({ focusVisible: true })
      return
    }
    const sent = answers.map((result, index) => ({
      ...questions[index].input,
      value: 'value' in result ? result.value : null,
    }))
    sentAnswers.add(sent)
    void onSubmit(sent)
  }
  const submitWithKeys = (event: ReactKeyboardEvent) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    const onCard =
      event.target instanceof Element && event.target.matches('[role=radio]')
    if (!onCard && !event.metaKey && !event.ctrlKey) return
    event.preventDefault()
    form.current?.requestSubmit()
  }

  return (
    // The keys and the focus are those of the fields in it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <form
      ref={form}
      noValidate
      className="awaiting-input-form"
      onSubmit={submit}
      onKeyDown={submitWithKeys}
      onFocus={(event) => setFocused(questionIndex(event.target))}
      onBlur={(event) => setFocused(questionIndex(event.relatedTarget))}
    >
      {questions.map((question, index) => {
        const result = answers[index]
        return (
          <QuestionField
            key={question.input.key}
            canvasId={canvasId}
            question={question}
            index={index}
            draft={draftOf(question)}
            problem={
              checked && 'problem' in result ? result.problem : undefined
            }
            keyed={keyed === index}
            disabled={loading}
            onAnswer={(draft) => answer(question, draft)}
            onClear={() => {
              answer(question, undefined)
              controls(index, '[role=radio]')[0]?.focus()
            }}
          />
        )
      })}
      <div className="flex flex-wrap items-center gap-x-space-base gap-y-space-xs">
        <Button type="submit" loading={loading} disabled={retired}>
          {t('agent.explore.submitContinue')}
        </Button>
        <output className="text-xs text-danger-fg">
          {checked &&
            open > 0 &&
            t('agent.runtimePanel.inputForm.remaining', { count: open })}
        </output>
      </div>
    </form>
  )
}

function QuestionField({
  canvasId,
  question,
  index,
  draft,
  problem,
  keyed,
  disabled,
  onAnswer,
  onClear,
}: {
  canvasId: string
  question: Question
  index: number
  draft: unknown
  problem?: Problem
  /** The number keys go to this question. */
  keyed: boolean
  disabled: boolean
  onAnswer: (draft: unknown) => void
  onClear: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const { input, kind, choices } = question
  const label = input.name ?? input.key
  const labelId = `${id}-label`
  const problemId = `${id}-problem`
  const openId = `${id}-open`
  const counted = openValue(question, draft)
  const text = typeof draft === 'string' ? draft : ''
  const answered = typeof draft === 'number'
  const described = {
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': problem
      ? problemId
      : counted === undefined
        ? undefined
        : openId,
  }
  const field = {
    id,
    ...described,
    'aria-required': input.optional ? undefined : true,
    disabled,
  }

  const control = () => {
    switch (kind) {
      case 'retired':
        return (
          <p className="text-sm text-danger-fg">
            {t('flow.retiredInputRunHint')}
          </p>
        )
      case 'cards':
        return (
          <RadioGroup
            className="awaiting-cards"
            data-keyed={keyed || undefined}
            aria-labelledby={labelId}
            {...described}
            required={!input.optional}
            disabled={disabled}
            value={answered ? String(draft) : ''}
            onValueChange={(value) => onAnswer(Number(value))}
          >
            {choices.map(({ value, label: name }, position) => (
              <Label key={position} className="awaiting-card">
                <RadioGroupItem
                  value={String(position)}
                  aria-keyshortcuts={String(position + 1)}
                />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {name ?? t(value ? 'common.yes' : 'common.no')}
                </span>
                <Kbd aria-hidden>{position + 1}</Kbd>
              </Label>
            ))}
          </RadioGroup>
        )
      case 'list':
        return (
          <SelectWithSearch
            {...field}
            allowClear={input.optional}
            ariaLabel={label}
            placeholder={t('common.select')}
            value={answered ? String(draft) : ''}
            onChange={(value) =>
              onAnswer(value === '' ? undefined : Number(value))
            }
            options={choices.map(({ label: name = '' }, position) => ({
              label: name,
              value: String(position),
            }))}
          />
        )
      case 'number':
        return (
          <Input
            {...field}
            type="number"
            step={input.type === BeginQueryType.Integer ? 1 : 'any'}
            value={text === NOT_A_NUMBER ? '' : text}
            onInput={({ currentTarget }) =>
              onAnswer(
                currentTarget.validity.badInput
                  ? NOT_A_NUMBER
                  : currentTarget.value,
              )
            }
            // Scrolling the page must not turn the number under the pointer.
            onWheel={(event) => event.currentTarget.blur()}
          />
        )
      case 'file':
        return (
          <FileUploadDirectUpload
            canvasId={canvasId}
            value={draft}
            onChange={onAnswer}
            multiple
            maxFiles={5}
            disabled={disabled}
          />
        )
      case 'line':
        return (
          <Input
            {...field}
            value={text}
            onChange={(event) => onAnswer(event.target.value)}
          />
        )
      default:
        return (
          <Textarea
            {...field}
            rows={kind === 'json' ? 5 : 3}
            value={text}
            onChange={(event) => onAnswer(event.target.value)}
            {...(kind === 'json' && {
              placeholder: '{}',
              className: 'font-mono',
              spellCheck: false,
            })}
          />
        )
    }
  }

  const labelled = kind === 'line' || kind === 'paragraph'
  const Name =
    labelled || kind === 'number' || kind === 'json' ? 'label' : 'span'
  return (
    <div data-question={index} data-invalid={problem && ''}>
      <div className="mb-space-xs flex flex-wrap items-baseline gap-x-space-xs text-sm">
        <Name
          id={labelId}
          {...(Name === 'label' && { htmlFor: id })}
          className="min-w-0 font-medium wrap-anywhere"
        >
          {label}
        </Name>
        {input.optional && (
          <span className="text-xs text-fg-subtle">
            {t('agent.runtimePanel.inputForm.optional')}
            {counted !== undefined && (
              <>
                {' · '}
                <span id={openId} className="text-fg-muted">
                  {t(
                    counted === 0
                      ? 'agent.runtimePanel.inputForm.openIsZero'
                      : 'agent.runtimePanel.inputForm.openIsNo',
                  )}
                </span>
              </>
            )}
          </span>
        )}
        {input.optional && kind === 'cards' && answered && !disabled && (
          <button
            type="button"
            className="ms-auto shrink-0 text-xs text-fg-muted underline-offset-2 hover:text-fg hover:underline"
            onClick={onClear}
          >
            {t('common.clear')}
          </button>
        )}
      </div>
      {control()}
      {problem && (
        <p id={problemId} className="mt-space-xs text-xs text-danger-fg">
          {t(PROBLEM_KEYS[problem])}
        </p>
      )}
    </div>
  )
}

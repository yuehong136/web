import {
  Children,
  isValidElement,
  useContext,
  useId,
  useState,
  type ReactNode,
} from 'react'
import type { ComponentProps } from '@ant-design/x-markdown'
import {
  CircleAlert,
  Info,
  Lightbulb,
  ListChecks,
  OctagonAlert,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { FinalAnswer } from './chat-workspace-context'
import './answer-blocks.css'

const alerts = {
  note: Info,
  tip: Lightbulb,
  important: CircleAlert,
  warning: TriangleAlert,
  caution: OctagonAlert,
}

function nodes(children: ReactNode) {
  return Children.toArray(children).filter(
    (child) => typeof child !== 'string' || child.trim(),
  )
}

// Only a standalone alert marker in the first paragraph has special meaning.
// Keep the already sanitized React children, including inline math and citations.
function readAlert(children: ReactNode) {
  const [first, ...rest] = nodes(children)
  if (
    !isValidElement<{ children: ReactNode }>(first) ||
    (first.type !== 'div' && first.type !== 'p')
  )
    return
  const [marker, br, ...body] = Children.toArray(first.props.children)
  if (typeof marker !== 'string') return
  const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i.exec(
    marker.trim(),
  )
  if (!match || (br !== undefined && !(isValidElement(br) && br.type === 'br')))
    return
  if (!body.length && !rest.length) return
  return { kind: match[1].toLowerCase() as keyof typeof alerts, body, rest }
}

export function AnswerQuote({ children }: ComponentProps) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const answer = useContext(FinalAnswer)
  const alert = answer !== null && readAlert(children as ReactNode)
  if (!alert) return <blockquote>{children as ReactNode}</blockquote>
  const Icon = alerts[alert.kind]
  return (
    <aside className="answer-note" data-kind={alert.kind} role="note">
      <div className="answer-note-label">
        <Icon aria-hidden className="size-icon-md" />
        {t(`reading.${alert.kind}`)}
      </div>
      {alert.body.length > 0 && <div>{alert.body}</div>}
      {alert.rest}
    </aside>
  )
}

interface Task {
  checked: boolean
  body: ReactNode[]
}

function readTasks(children: ReactNode) {
  const items = nodes(children)
  if (!items.length || items.length > 100) return
  const tasks: Task[] = []
  for (const li of items) {
    if (!isValidElement<{ children: ReactNode }>(li) || li.type !== 'li') return
    const [input, ...body] = Children.toArray(li.props.children)
    if (
      !isValidElement<React.ComponentProps<'input'>>(input) ||
      input.type !== 'input' ||
      input.props.type !== 'checkbox' ||
      !input.props.disabled ||
      !body.length ||
      body.some(
        (child) =>
          isValidElement(child) &&
          ['ul', 'ol', 'input'].includes(String(child.type)),
      )
    )
      return
    tasks.push({
      checked: Boolean(input.props.defaultChecked ?? input.props.checked),
      body,
    })
  }
  return tasks
}

function TaskList({ tasks, source }: { tasks: Task[]; source: string }) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const id = useId()
  const [changes, setChanges] = useState<Set<number>>(() => new Set())
  // An edit or regeneration can replace a list without replacing the message.
  const [reviewed, setReviewed] = useState(source)
  if (source !== reviewed) {
    setReviewed(source)
    setChanges(new Set())
  }
  const checked = tasks.map(
    (task, index) => task.checked !== changes.has(index),
  )
  const done = checked.filter(Boolean).length
  return (
    <section className="answer-tasks" aria-label={t('reading.checklist')}>
      <div className="answer-task-heading">
        <ListChecks
          aria-hidden
          className="size-icon-md shrink-0 text-accent-fg"
        />
        <span className="font-medium">{t('reading.checklist')}</span>
        <span className="text-xs text-fg-muted tabular-nums" aria-live="polite">
          {t('reading.progress', { done, total: tasks.length })}
        </span>
        <Button
          className="ms-auto"
          size="sm"
          variant="ghost"
          disabled={!changes.size}
          aria-label={t('reading.reset')}
          title={t('reading.reset')}
          onClick={() => setChanges(new Set())}
        >
          <RotateCcw className="size-icon-sm" aria-hidden />
        </Button>
      </div>
      <progress aria-hidden max={tasks.length} value={done} />
      <ul>
        {tasks.map(({ body }, index) => (
          <li key={index} data-checked={checked[index]}>
            <Checkbox
              aria-labelledby={`${id}-${index}`}
              checked={checked[index]}
              onCheckedChange={() => {
                setChanges((current) => {
                  const next = new Set(current)
                  if (next.has(index)) next.delete(index)
                  else next.add(index)
                  return next
                })
              }}
            />
            <div id={`${id}-${index}`}>{body}</div>
          </li>
        ))}
      </ul>
      <div className="answer-task-hint">{t('reading.local')}</div>
    </section>
  )
}

export function AnswerList({ children }: ComponentProps) {
  const answer = useContext(FinalAnswer)
  const tasks = answer !== null && readTasks(children as ReactNode)
  if (!tasks || answer === null) return <ul>{children as ReactNode}</ul>
  return <TaskList tasks={tasks} source={answer} />
}

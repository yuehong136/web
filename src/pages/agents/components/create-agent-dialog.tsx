import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client-types'
import { CreateDialog } from '@/components/patterns/create-dialog'
import {
  ENTITY_KIND_ICON,
  type EntityKind,
} from '@/components/patterns/entity-kind'
import { TypeCards } from '@/components/patterns/type-cards'
import { Input } from '@/components/ui/input'
import { AgentCanvasType } from '@/types/agent'

interface CreateAgentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreateGroup?: (title: string) => void
  onConfirm: (payload: {
    title: string
    kind: AgentCanvasType
  }) => Promise<void> | void
}

type CreationKind = AgentCanvasType | 'compilation'
const KINDS: { value: CreationKind; kind: EntityKind; tone: string }[] = [
  {
    value: AgentCanvasType.AGENT,
    kind: 'agent',
    tone: 'bg-avatar-7-bg text-avatar-7-fg',
  },
  {
    value: AgentCanvasType.PIPELINE,
    kind: 'workflow',
    tone: 'bg-avatar-4-bg text-avatar-4-fg',
  },
  {
    value: 'compilation',
    kind: 'knowledge',
    tone: 'bg-avatar-5-bg text-avatar-5-fg',
  },
]

/** The service answers a second agent of the same name in plain English. */
export const isNameTaken = (error: unknown) =>
  error instanceof APIError && / already exists\.?$/.test(error.message)

/** One state for the name and what is wrong with it; typing takes it back. */
export function useAgentName(initial = '') {
  const { t } = useTranslation()
  const [name, setName] = useState(initial)
  const [problem, setProblem] = useState<'required' | 'taken'>()
  return {
    name: name.trim(),
    setProblem,
    field: {
      label: t('common.name'),
      value: name,
      maxLength: 255,
      onChange: (event: { target: { value: string } }) => {
        setName(event.target.value)
        setProblem(undefined)
      },
      error: problem && t(`agents.createDialog.${problem}`),
    },
  }
}

/** Names a new agent or pipeline, creates it and opens its canvas. */
export function CreateAgentDialog({ open, ...props }: CreateAgentDialogProps) {
  return open ? <CreateAgentForm {...props} /> : null
}

function CreateAgentForm({
  onOpenChange,
  onConfirm,
  onCreateGroup,
}: Omit<CreateAgentDialogProps, 'open'>) {
  const { t } = useTranslation()
  const { name, setProblem, field } = useAgentName()
  const nameField = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<CreationKind>(AgentCanvasType.AGENT)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  const submit = async () => {
    setFailed(false)
    if (!name) {
      setProblem('required')
      return
    }
    if (kind === 'compilation') {
      onCreateGroup?.(name)
      return
    }
    setPending(true)
    try {
      await onConfirm({ title: name, kind })
      onOpenChange(false)
    } catch (error) {
      if (isNameTaken(error)) setProblem('taken')
      else setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <CreateDialog
      modal
      size="lg"
      onClose={() => onOpenChange(false)}
      title={t('agents.createAsset')}
      description={t('agents.createDialog.description')}
      submitLabel={
        kind === 'compilation'
          ? t('agents.configureGroup')
          : t('agents.createDialog.submit')
      }
      pending={pending}
      initialFocus={nameField}
      onSubmit={() => void submit()}
      error={failed ? t('agents.createFailed') : undefined}
    >
      <TypeCards<CreationKind>
        className={onCreateGroup ? 'sm:grid-cols-3' : undefined}
        label={t('agents.type')}
        value={kind}
        onChange={setKind}
        cards={KINDS.filter(
          ({ value }) => value !== 'compilation' || onCreateGroup,
        ).map(({ value, kind: entity, tone }) => {
          const Icon = ENTITY_KIND_ICON[entity]
          return {
            value,
            tone,
            icon: <Icon />,
            label:
              value === 'compilation'
                ? t('knowledge.compilation.group')
                : t(`agents.createDialog.${value}`),
            description:
              value === 'compilation'
                ? t('agents.groupPurpose')
                : t(`agents.createDialog.${value}Purpose`),
          }
        })}
      />
      <Input
        {...field}
        maxLength={kind === 'compilation' ? 128 : field.maxLength}
        ref={nameField}
        id="new-agent-name"
        placeholder={t('agents.createDialog.namePlaceholder')}
      />
    </CreateDialog>
  )
}

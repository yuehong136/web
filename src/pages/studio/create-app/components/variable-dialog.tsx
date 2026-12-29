import { useId, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { DEFAULT_VARIABLE_FORM } from '../constants'
import type { CreateAppPageController } from '../hooks/use-create-app-page'

type VariableBindings = Pick<
  CreateAppPageController,
  | 'showVariableModal'
  | 'setShowVariableModal'
  | 'variableForm'
  | 'setVariableForm'
  | 'handleAddVariable'
>
export function VariableDialog({
  controller,
  returnFocusRef,
}: {
  controller: VariableBindings
  returnFocusRef: RefObject<HTMLElement | null>
}) {
  const {
    showVariableModal,
    setShowVariableModal,
    variableForm,
    setVariableForm,
    handleAddVariable,
  } = controller
  const { t } = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<ReturnType<typeof handleAddVariable>>()
  const close = () => {
    setError(undefined)
    setShowVariableModal(false)
    setVariableForm(DEFAULT_VARIABLE_FORM)
  }
  return (
    <Dialog
      open={showVariableModal}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent size="sm" modal returnFocusRef={returnFocusRef}>
        <DialogHeader>
          <DialogTitle>{t('studio.editor.addVariable')}</DialogTitle>
        </DialogHeader>
        <form
          id={id}
          noValidate
          className="space-y-space-lg p-space-lg"
          onSubmit={(event) => {
            event.preventDefault()
            const failure = handleAddVariable()
            setError(failure)
            if (failure) input.current?.focus()
          }}
        >
          <div className="space-y-space-sm">
            <Label htmlFor={`${id}-key`}>
              {t('studio.editor.variableName')}
            </Label>
            <Input
              id={`${id}-key`}
              ref={input}
              value={variableForm.key}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error ? id + '-error' : undefined}
              onChange={(event) => {
                setError(undefined)
                setVariableForm((previous) => ({
                  ...previous,
                  key: event.target.value,
                }))
              }}
              placeholder={t('studio.editor.variableNamePlaceholder')}
            />
            {error && (
              <p
                role="alert"
                id={id + '-error'}
                className="text-sm text-danger-fg"
              >
                {t(`studio.editor.${error}`)}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-space-base">
            <Label htmlFor={`${id}-optional`}>
              {t('studio.editor.optional')}
            </Label>
            <Switch
              id={`${id}-optional`}
              checked={variableForm.optional}
              onCheckedChange={(optional) =>
                setVariableForm((previous) => ({ ...previous, optional }))
              }
            />
          </div>
          <p className="text-xs leading-relaxed text-fg-muted">
            {t('studio.editor.variableLimit')}
          </p>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('studio.editor.cancel')}
          </Button>
          <Button type="submit" form={id}>
            {t('studio.editor.add')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import type { RefObject } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CompilationGroup } from '@/api/knowledge-compilation'
import {
  dialogCloseClass,
  DialogBody,
  DialogHeader,
} from '@/components/ui/dialog'
import {
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { useTemplateGroups } from '@/hooks/use-knowledge-compilation'
import { GroupForm } from '@/pages/knowledge/compilation/group-form'

interface CreateCompilerGroupProps {
  returnFocusRef: RefObject<HTMLButtonElement | null>
  canSelect: boolean
  onDone: (group?: CompilationGroup) => void
}

export function CreateCompilerGroup({
  returnFocusRef,
  canSelect,
  onDone,
}: CreateCompilerGroupProps) {
  const { t } = useTranslation()
  // The compiler already observes the owner's group list. Load built-in
  // templates only while this editor is open.
  const editor = useTemplateGroups(true, false)
  return (
    <ModalRoot
      open
      disablePointerDismissal
      onOpenChange={(open, details) => {
        if (editor.save.isPending) details.cancel()
        else if (!open) onDone()
      }}
    >
      <ModalContent
        className="flex max-w-xl flex-col overflow-hidden"
        finalFocus={() => returnFocusRef.current}
      >
        <DialogHeader>
          <ModalTitle className="pr-space-2xl text-lg font-semibold">
            {t('knowledge.compilation.newGroup')}
          </ModalTitle>
          <ModalDescription className="mt-space-xs text-sm text-fg-muted">
            {t(
              canSelect
                ? 'flow.compilerSelectCreated'
                : 'flow.compilerKeepSelection',
            )}
          </ModalDescription>
        </DialogHeader>
        <DialogBody className="pb-0">
          <GroupForm editor={editor} pipelineOnly done={onDone} />
        </DialogBody>
        <ModalClose
          disabled={editor.save.isPending}
          className={dialogCloseClass}
          aria-label={t('common.close')}
        >
          <X className="size-icon-sm" aria-hidden />
        </ModalClose>
      </ModalContent>
    </ModalRoot>
  )
}

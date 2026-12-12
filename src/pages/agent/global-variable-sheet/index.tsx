import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { Plus, Trash2 } from 'lucide-react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AddVariableModal } from './add-variable-modal'
import { useGlobalVariableSheet } from './hooks'

interface GlobalVariableSheetProps {
  hideModal?: (open: boolean) => void
}

function isPreviewableValue(value: unknown) {
  return (
    value !== undefined &&
    value !== null &&
    typeof value !== 'object' &&
    !Array.isArray(value)
  )
}

export function GlobalVariableSheet({ hideModal }: GlobalVariableSheetProps) {
  const { t } = useTranslation()
  const {
    variables,
    loading,
    addModalOpen,
    editingVariable,
    showAddModal,
    showEditModal,
    hideAddModal,
    handleSubmit,
    handleDelete,
  } = useGlobalVariableSheet()
  const entries = Object.entries(variables)
  const detailsId = useId()
  const addButton = useRef<HTMLButtonElement>(null)
  const editButtons = useRef<Array<HTMLButtonElement | null>>([])

  const removeVariable = async (
    key: string,
    index: number,
    source: HTMLButtonElement,
  ) => {
    const doc = source.ownerDocument
    const wasFocused = doc.activeElement === source
    const neighbor =
      editButtons.current[index + 1] ?? editButtons.current[index - 1]
    await handleDelete(key)
    if (!wasFocused) return
    // The save disables the buttons until the refreshed list commits. Never
    // reclaim focus if the user moved to another control during the request.
    requestAnimationFrame(() => {
      if (doc.activeElement !== doc.body) return
      const target = source.isConnected
        ? source
        : (neighbor ?? addButton.current)
      target?.focus()
    })
  }

  return (
    <Sheet open onOpenChange={hideModal} modal={false} disablePointerDismissal>
      <SheetContent
        showOverlay={false}
        className={cn('top-20 flex h-auto flex-col gap-0 p-0')}
      >
        <SheetHeader className="p-space-lg">
          <SheetTitle className="flex items-center gap-space-sm">
            {t('flow.conversationVariable', '会话变量')}
          </SheetTitle>
          <SheetDescription>
            {t(
              'flow.conversationVariableDescription',
              'Manage variables saved to the Agent DSL and exposed as env.* prompt variables.',
            )}
          </SheetDescription>
        </SheetHeader>

        <div className="px-space-lg pb-space-lg">
          <Button
            ref={addButton}
            type="button"
            variant="outline"
            className="w-full"
            onClick={showAddModal}
            aria-haspopup="dialog"
            disabled={loading}
          >
            <Plus className="mr-space-xs size-4" />
            {t('flow.add', '添加')}
          </Button>
        </div>

        <div className="min-h-0 overflow-auto px-space-lg pb-space-lg">
          {entries.length === 0 ? (
            <div className="py-space-xl text-center text-fg-muted">
              {t('flow.noVariables', '暂无变量')}
            </div>
          ) : (
            <ul className="space-y-space-sm" aria-busy={loading}>
              {entries.map(([key, item], index) => {
                const name = item.name || key
                const typeId = `${detailsId}-type-${index}`
                const valueId = `${detailsId}-value-${index}`
                const preview = isPreviewableValue(item.value)
                return (
                  <li
                    key={key}
                    className="flex items-center rounded-radius-lg border border-line pr-space-sm"
                  >
                    <Button
                      ref={(node) => {
                        editButtons.current[index] = node
                      }}
                      type="button"
                      variant="ghost"
                      className="min-h-14 min-w-0 flex-1 flex-col items-stretch gap-0 px-space-lg py-space-sm text-left"
                      aria-haspopup="dialog"
                      aria-label={`${t('flow.editVariable')} ${name}`}
                      aria-describedby={
                        preview ? `${typeId} ${valueId}` : typeId
                      }
                      disabled={loading}
                      onClick={() => showEditModal(key)}
                    >
                      <span className="flex min-w-0 items-center gap-space-sm">
                        <span className="truncate font-medium text-fg">
                          {name}
                        </span>
                        <span
                          id={typeId}
                          className="shrink-0 text-sm font-medium text-fg-muted"
                        >
                          {item.type}
                        </span>
                      </span>
                      {preview ? (
                        <span
                          id={valueId}
                          className="truncate text-sm font-normal text-fg-muted"
                        >
                          {String(item.value)}
                        </span>
                      ) : null}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${t('common.delete')} ${name}`}
                      disabled={loading}
                      onClick={(event) =>
                        void removeVariable(key, index, event.currentTarget)
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        {addModalOpen ? (
          <AddVariableModal
            visible={addModalOpen}
            hideModal={hideAddModal}
            onSubmit={handleSubmit}
            defaultValues={editingVariable}
            loading={loading}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

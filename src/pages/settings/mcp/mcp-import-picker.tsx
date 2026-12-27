import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { FileJson, FolderOpen, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { readMCPFiles, type MCPFileSelection } from './mcp-import-files'

export function MCPImportPicker({
  selection,
  onChange,
  disabled,
}: {
  selection?: MCPFileSelection
  onChange: (selection?: MCPFileSelection) => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const files = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => () => pending.current?.abort(), [])

  const choose = async (input: HTMLInputElement) => {
    const sources = Array.from(input.files ?? [])
    input.value = ''
    if (!sources.length || disabled) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    onChange({ state: 'reading' })
    try {
      const next = await readMCPFiles(sources, controller.signal)
      if (!controller.signal.aborted) onChange(next)
    } catch {
      if (!controller.signal.aborted)
        onChange({ state: 'error', reason: 'readFailed' })
    }
  }

  const names =
    selection?.state === 'ready' ? Object.keys(selection.servers) : []
  return (
    <div className="flex flex-col gap-space-sm">
      <div hidden>
        <Input
          ref={files}
          type="file"
          multiple
          accept=".json,application/json"
          disabled={disabled}
          onChange={(event) => void choose(event.currentTarget)}
        />
        <Input
          ref={folder}
          type="file"
          multiple
          disabled={disabled}
          onChange={(event) => void choose(event.currentTarget)}
        />
      </div>
      <div className="flex flex-wrap gap-space-sm">
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          leftIcon={<FileJson className="size-icon-sm" aria-hidden />}
          onClick={() => files.current?.click()}
        >
          {t('mcp.batch.chooseFiles')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          leftIcon={<FolderOpen className="size-icon-sm" aria-hidden />}
          onClick={() => {
            folder.current?.setAttribute('webkitdirectory', '')
            folder.current?.click()
          }}
        >
          {t('mcp.batch.chooseFolder')}
        </Button>
        {selection && (
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            leftIcon={<X className="size-icon-sm" aria-hidden />}
            onClick={() => {
              pending.current?.abort()
              onChange()
            }}
          >
            {t('mcp.batch.clearFiles')}
          </Button>
        )}
      </div>
      {selection?.state === 'reading' ? (
        <output className="text-xs text-fg-muted">
          {t('mcp.batch.reading')}
        </output>
      ) : selection?.state === 'error' ? (
        <p role="alert" className="text-xs wrap-anywhere text-danger-fg">
          {selection.file && <strong>{selection.file} </strong>}
          {t(`mcp.batch.${selection.reason}`)}
        </p>
      ) : selection?.state === 'ready' ? (
        <div
          aria-live="polite"
          className="space-y-space-xs rounded-radius-md border border-line-subtle p-space-sm text-xs"
        >
          <p className="font-medium text-fg">
            {t('mcp.batch.fileSummary', {
              files: selection.files,
              servers: names.length,
            })}
          </p>
          <ul className="max-h-32 list-inside list-disc overflow-auto text-fg-muted">
            {names.map((name) => (
              <li key={name} className="wrap-anywhere">
                {name}
              </li>
            ))}
          </ul>
          {selection.replaced > 0 && (
            <p className="text-warning-fg">
              {t('mcp.batch.replaced', { total: selection.replaced })}
            </p>
          )}
          {selection.skipped > 0 && (
            <p className="text-fg-muted">
              {t('mcp.batch.skipped', { total: selection.skipped })}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}

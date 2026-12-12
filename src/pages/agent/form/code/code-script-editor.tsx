import { configureMonacoLoader } from '@/components/jsonjoy-builder/lib/configure-monaco-loader'
import { useMonacoTheme } from '@/components/jsonjoy-builder/hooks/use-monaco-theme'
import { Button } from '@/components/ui/button'
import { KbdShortcut } from '@/components/ui/kbd'
import { Tooltip } from '@/components/ui/tooltip'
import MonacoEditor, {
  type BeforeMount,
  type OnMount,
} from '@monaco-editor/react'
import {
  ModalRoot,
  ModalTitle,
  ModalDescription,
  ModalClose,
  ModalContent,
  ModalTrigger,
} from '@/components/ui/modal-primitives'
import { cn } from '@/lib/utils'
import { dialogPanelMotionClass } from '@/components/ui/overlay-motion'
import { Code2, Loader2, Maximize2, Minimize2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createCodeEditorOptions,
  getCodeLanguageLabel,
  getCodeLineCount,
} from './code-editor-config'
import type { ProgrammingLanguageValue } from './types'
import { useExpandedEditorFocus } from './use-expanded-editor-focus'

configureMonacoLoader()

interface CodeScriptEditorProps {
  value: string
  language: ProgrammingLanguageValue
  onChange: (value: string) => void
  onBlur?: () => void
}

export function CodeScriptEditor({
  value,
  language,
  onChange,
  onBlur,
}: CodeScriptEditorProps) {
  const { t } = useTranslation()
  const expandLabel = t('flow.codeEditorExpand', 'Open wide code editor')
  const collapseLabel = t(
    'flow.codeEditorCollapse',
    'Return to node configuration',
  )
  const [isExpanded, setIsExpanded] = useState(false)
  const { currentTheme, defineMonacoThemes } = useMonacoTheme()
  const monacoRef = useRef<Parameters<BeforeMount>[0] | null>(null)
  const inlineBlurSubscriptionRef = useRef<{ dispose: () => void } | null>(null)
  const expandedBlurSubscriptionRef = useRef<{ dispose: () => void } | null>(
    null,
  )
  const { expandedContentRef, focusExpandedEditor, registerExpandedEditor } =
    useExpandedEditorFocus(isExpanded)
  const languageLabel = getCodeLanguageLabel(language)
  const editorAriaLabel = t(
    'flow.codeEditorAriaLabel',
    '{{language}} code editor',
    { language: languageLabel },
  )
  const lineCount = useMemo(() => getCodeLineCount(value), [value])
  const editorOptions = useMemo(
    () => createCodeEditorOptions({ ariaLabel: editorAriaLabel, language }),
    [editorAriaLabel, language],
  )

  const handleBeforeMount = useCallback<BeforeMount>(
    (monaco) => {
      monacoRef.current = monaco
      defineMonacoThemes(monaco)
      monaco.editor.setTheme(currentTheme)
    },
    [currentTheme, defineMonacoThemes],
  )

  const handleInlineMount = useCallback<OnMount>(
    (editor, monaco) => {
      monacoRef.current = monaco
      monaco.editor.setTheme(currentTheme)
      inlineBlurSubscriptionRef.current?.dispose()
      inlineBlurSubscriptionRef.current = editor.onDidBlurEditorWidget(() =>
        onBlur?.(),
      )
    },
    [currentTheme, onBlur],
  )

  const handleExpandedMount = useCallback<OnMount>(
    (editor, monaco) => {
      registerExpandedEditor(editor)
      monacoRef.current = monaco
      monaco.editor.setTheme(currentTheme)
      expandedBlurSubscriptionRef.current?.dispose()
      expandedBlurSubscriptionRef.current = editor.onDidBlurEditorWidget(() =>
        onBlur?.(),
      )
    },
    [currentTheme, onBlur, registerExpandedEditor],
  )

  useEffect(() => {
    monacoRef.current?.editor.setTheme(currentTheme)
  }, [currentTheme])

  useEffect(
    () => () => {
      inlineBlurSubscriptionRef.current?.dispose()
      expandedBlurSubscriptionRef.current?.dispose()
    },
    [],
  )

  const loading = (
    <output
      className="flex h-full items-center justify-center gap-space-sm bg-sunken text-sm text-fg-muted"
      aria-live="polite"
    >
      <Loader2 className="size-icon-md animate-spin" />
      {t('flow.codeEditorLoading', 'Loading code editor…')}
    </output>
  )

  return (
    <ModalRoot
      open={isExpanded}
      onOpenChange={setIsExpanded}
      disablePointerDismissal
    >
      <div className="overflow-hidden rounded-radius-lg border border-line bg-surface shadow-elevation-low">
        <div className="flex items-center justify-between border-b border-line-subtle bg-sunken px-space-sm py-space-xs">
          <div className="flex min-w-0 items-center gap-space-sm">
            <Code2 className="size-icon-sm shrink-0 text-fg-muted" />
            <span className="text-sm font-medium text-fg">
              {t('flow.code', 'Code')}
            </span>
            <span className="rounded-radius-sm border border-line-subtle bg-surface px-space-xs py-space-xs text-xs font-medium text-fg-muted">
              {languageLabel}
            </span>
          </div>

          <Tooltip
            asChild
            content={expandLabel}
            side="left"
            delayDuration={300}
          >
            <ModalTrigger
              aria-label={expandLabel}
              render={<Button type="button" variant="ghost" size="icon-sm" />}
            >
              <Maximize2 aria-hidden className="size-icon-sm" />
            </ModalTrigger>
          </Tooltip>
        </div>

        <MonacoEditor
          height={320}
          language={language}
          value={value}
          theme={currentTheme}
          beforeMount={handleBeforeMount}
          onMount={handleInlineMount}
          onChange={(nextValue) => onChange(nextValue ?? '')}
          loading={loading}
          options={editorOptions}
        />
      </div>

      <ModalContent
        backdropClassName="z-[70]"
        ref={expandedContentRef}
        tabIndex={-1}
        className={cn(
          'z-[71] flex h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[1600px] flex-col overflow-hidden rounded-radius-lg bg-surface xl:h-[90dvh] xl:w-[90vw]',
          dialogPanelMotionClass,
        )}
        initialFocus={() => {
          expandedContentRef.current?.focus({ preventScroll: true })
          focusExpandedEditor()
          return false
        }}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-line-subtle bg-sunken px-space-base py-space-sm">
          <div className="flex min-w-0 items-center gap-space-sm">
            <span className="flex size-icon-xl shrink-0 items-center justify-center rounded-radius-md bg-accent-soft text-accent-fg">
              <Code2 className="size-icon-sm" />
            </span>
            <div className="min-w-0">
              <ModalTitle className="truncate text-base font-semibold text-fg">
                {t('flow.codeEditorTitle', 'Code editor')}
              </ModalTitle>
              <ModalDescription className="sr-only">
                {t(
                  'flow.codeEditorDescription',
                  'Edit the current Code node script in a focused workspace.',
                )}
              </ModalDescription>
            </div>
            <span className="rounded-radius-sm border border-line-subtle bg-surface px-space-xs py-space-xs text-xs font-medium text-fg-muted">
              {languageLabel}
            </span>
          </div>

          <Tooltip
            asChild
            content={collapseLabel}
            side="bottom"
            delayDuration={300}
          >
            <ModalClose
              aria-label={collapseLabel}
              render={<Button type="button" variant="ghost" size="icon-sm" />}
            >
              <Minimize2 aria-hidden className="size-icon-sm" />
            </ModalClose>
          </Tooltip>
        </header>

        <div className="min-h-0 flex-1">
          <MonacoEditor
            height="100%"
            language={language}
            value={value}
            theme={currentTheme}
            beforeMount={handleBeforeMount}
            onMount={handleExpandedMount}
            onChange={(nextValue) => onChange(nextValue ?? '')}
            loading={loading}
            options={editorOptions}
          />
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-line-subtle bg-sunken px-space-base py-space-xs text-xs text-fg-muted">
          <span>
            {t('flow.codeEditorLineCount', 'Lines: {{count}}', {
              count: lineCount,
            })}
          </span>
          <span className="hidden items-center gap-space-xs sm:flex">
            <KbdShortcut keys="Esc" />
            {t('flow.codeEditorEscapeHint', 'Return to node configuration')}
          </span>
        </footer>
      </ModalContent>
    </ModalRoot>
  )
}

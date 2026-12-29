import {
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import { compilationAPI, type Article } from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Textarea } from '@/components/ui/textarea'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { pageKey } from './pages'
import { Feedback } from '../common'
import { Markdown } from '../markdown'
import '@/styles/typography.css'

/** The page as Markdown, with what it will look like beside it. */
export function ArticleEditor({
  id,
  article,
  initial,
  queryKey,
  building,
  onClose,
}: {
  id: string
  article: Article
  /** Where the draft starts: the page as it is, or an earlier version of it. */
  initial: string
  queryKey: readonly unknown[]
  /** The server takes no changes while the wiki is being written. */
  building: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [draft, edit] = useState(initial)
  const [comments, describe] = useState('')
  const [pane, setPane] = useState<'source' | 'preview'>('source')
  const [discarding, askDiscard] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const preview = useDeferredValue(draft)
  const changed = draft !== article.content_md_rendered
  const save = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (content: string) => {
      const result = await compilationAPI.update(
        id,
        article,
        content,
        comments.trim(),
      )
      if (!result) throw new APIError(404, 'MISSING_PAGE', 'Missing page')
      return result
    },
    onSuccess: async (result) => {
      client.setQueryData(queryKey, result)
      await Promise.all(
        [
          ['versions', pageKey(article)],
          ['graph'],
          ['search'],
          ['articles'],
        ].map(([kind, ...parts]) =>
          client.invalidateQueries({
            queryKey: compilationKeys.result(id, kind, ...parts),
          }),
        ),
      )
      onClose()
    },
  })
  const unsaved = changed && !save.isSuccess
  const guard = useLeaveGuard(unsaved, { holdQuery: true })
  useEffect(() => {
    input.current?.focus({ preventScroll: true })
    input.current?.setSelectionRange(0, 0)
  }, [])
  const submit = () => {
    if (changed && draft.trim() && !building && !save.isPending)
      save.mutate(draft)
  }
  // Also while the focus is in the list beside the editor.
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 's' || event.altKey || event.shiftKey)
      return
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    submit()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onShortcut(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])
  return (
    <form
      className="wiki-editor"
      data-pane={pane}
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <header className="wiki-editor-head">
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          {t('knowledge.compilation.editing', { title: article.title })}
        </h2>
        <SegmentedControl
          size="sm"
          className="wiki-editor-panes"
          aria-label={t('knowledge.compilation.editorView')}
          value={pane}
          onValueChange={setPane}
          options={[
            { value: 'source', label: t('common.edit') },
            { value: 'preview', label: t('knowledge.compilation.preview') },
          ]}
        />
      </header>
      <div className="wiki-editor-body">
        <Textarea
          ref={input}
          aria-label={t('knowledge.compilation.article')}
          value={draft}
          onChange={(event) => edit(event.target.value)}
          disabled={save.isPending}
          maxLength={2000000}
          className="wiki-editor-source"
        />
        <section
          aria-label={t('knowledge.compilation.preview')}
          className="wiki-editor-preview scroll-area"
        >
          <div className="markdown-content prose wiki-text">
            <Markdown text={preview} className="break-words" />
          </div>
        </section>
      </div>
      <footer className="wiki-editor-foot">
        {building && (
          <p role="status" className="w-full text-sm text-fg-muted">
            {t('knowledge.compilation.saveAfterBuild')}
          </p>
        )}
        <Feedback error={save.error} />
        <div className="wiki-editor-actions">
          <Input
            aria-label={t('knowledge.compilation.message')}
            placeholder={t('knowledge.compilation.messageHint')}
            maxLength={4096}
            value={comments}
            onChange={(event) => describe(event.target.value)}
            disabled={save.isPending}
          />
          <Button
            type="button"
            variant="ghost"
            disabled={save.isPending}
            onClick={() => (changed ? askDiscard(true) : onClose())}
          >
            {t('knowledge.common.cancel')}
          </Button>
          <Button
            type="submit"
            loading={save.isPending}
            disabled={!draft.trim() || !changed || building}
          >
            {t('knowledge.common.save')}
          </Button>
        </div>
      </footer>
      <ConfirmDialog
        open={discarding || guard.held}
        onOpenChange={(open) => {
          if (open) return
          askDiscard(false)
          if (guard.held) guard.stay()
        }}
        title={t('knowledge.compilation.discardTitle')}
        description={t('knowledge.compilation.discardNote')}
        confirmLabel={t('knowledge.compilation.discard')}
        cancelLabel={t('knowledge.compilation.keepEditing')}
        variant="destructive"
        onConfirm={() => {
          askDiscard(false)
          if (guard.held) guard.leave()
          else onClose()
        }}
      />
    </form>
  )
}

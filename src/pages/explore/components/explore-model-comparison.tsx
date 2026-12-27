import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { ArrowDown, ArrowUp, Columns2, Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { ChatThreadHeader } from '@/components/chat/chat-thread-header'
import { ChatWorkspace } from '@/components/chat/chat-workspace'
import type { RetrievalDepth } from '@/api/conversation'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { ExploreMessageAttachments } from '@/pages/explore/components/message-attachments'
import { ComparisonColumn } from '@/pages/explore/components/comparison-column'
import { ComparisonComposer } from '@/pages/explore/components/comparison-composer'
import {
  ComparisonModelPicker,
  ComparisonStatus,
} from '@/pages/explore/components/comparison-model-picker'
import {
  useModelComparison,
  type ModelComparisonOptions,
} from '@/pages/explore/hooks/use-model-comparison'
import type { ModelRequestState } from '@/hooks/use-model-selector-request'
import { cn } from '@/lib/utils'
import '@/pages/explore/components/model-comparison.css'

interface ComparisonProps extends ModelComparisonOptions {
  appName: string
  modelRequest: ModelRequestState
  canSearch: boolean
  defaultDepth?: RetrievalDepth
  internetAvailable: boolean
}

export function CompareModelsButton({
  onClick,
  disabled,
}: {
  onClick: () => void
  disabled: boolean
}) {
  const { t } = useTranslation()
  const title = t('explore.comparison.open')
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-label={title}
      title={title}
      disabled={disabled}
    >
      <Columns2 aria-hidden />
      <span className="max-sm:sr-only">{title}</span>
    </Button>
  )
}

function useFollowTurns(count: number, view: string) {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState(false)
  const [above, setAbove] = useState(false)
  const question = useRef<HTMLElement | null>(null)
  const back = () => {
    question.current?.scrollIntoView({ block: 'start', inline: 'nearest' })
  }
  const follow = useRef(true)
  const positions = useRef(new Map<string, { count: number; top: number }>())
  const jump = useCallback(() => {
    const element = scroller.current
    if (element) element.scrollTop = element.scrollHeight
    follow.current = true
  }, [])
  // A narrow screen shows one column. Switching tabs must not scroll the next
  // model to the previous answer's offset, or throw away the reader's place.
  useLayoutEffect(() => {
    const element = scroller.current
    const inner = content.current
    const latest = inner?.lastElementChild
    if (!element || !inner || !latest) return
    const saved = positions.current.get(view)
    const start =
      latest.getBoundingClientRect().top - inner.getBoundingClientRect().top
    element.scrollTop = saved?.count === count ? saved.top : start
    const atEnd = () =>
      element.scrollHeight - element.scrollTop - element.clientHeight < 72
    follow.current = atEnd()
    const observe = () => {
      positions.current.set(view, { count, top: element.scrollTop })
      follow.current = atEnd()
      setAway(!follow.current)
      // A row is shared by all models. Locate the question under the top edge
      // even when one reply is several screens longer than its neighbours.
      const top = element.getBoundingClientRect().top
      let turn = inner.lastElementChild
      while (
        turn?.previousElementSibling &&
        turn.getBoundingClientRect().top > top + 1
      )
        turn = turn.previousElementSibling
      question.current = turn instanceof HTMLElement ? turn : null
      setAbove(!!turn && top - turn.getBoundingClientRect().top > 96)
    }
    element.addEventListener('scroll', observe)
    const resize = new ResizeObserver(() => {
      // A whole long response can arrive in one frame. Leave its beginning
      // readable instead of jumping over an entire screen of new text.
      if (
        follow.current &&
        element.scrollHeight - element.scrollTop < element.clientHeight * 2
      )
        jump()
      observe()
    })
    resize.observe(inner)
    resize.observe(element)
    return () => {
      element.removeEventListener('scroll', observe)
      resize.disconnect()
    }
  }, [view, count, jump])
  return { scroller, content, jump, away, back, above }
}

export function ExploreModelComparison({
  appName,
  modelRequest,
  internetAvailable,
  canSearch,
  defaultDepth,
  ...options
}: ComparisonProps) {
  const { t } = useTranslation()
  const { providers, settings, appId, onClose } = options
  const comparison = useModelComparison(options)
  const { turns, columns, focus, statuses, running, setFocus } = comparison
  const [draft, setDraft] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const { selected, setSelected } = comparison
  const active = focus ?? Math.min(selected, columns.length - 1)
  const ready = columns.length > 0
  const empty = !turns.length
  const input = useRef<ChatComposerRef>(null)
  const { scroller, content, jump, away, back, above } = useFollowTurns(
    turns.length,
    [focus === undefined ? 'all' : 'focus', columns[active]?.branch].join(':'),
  )
  const continueHere = useCallback(
    (index: number) => {
      setFocus(index)
      setSelected(index)
      input.current?.focus()
    },
    [setFocus, setSelected],
  )
  const next = comparison.next
  const visible = columns
    .map((column, index) => ({ column, index }))
    .filter(({ index }) => focus === undefined || focus === index)
  useEffect(() => {
    input.current?.focus()
  }, [])
  useEffect(() => {
    if (!draft && empty) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [draft, empty])

  return (
    <ChatWorkspace scopeKey={`compare:${appId}`}>
      <section
        className="model-comparison flex h-full min-h-0 min-w-0 flex-col bg-surface"
        data-count={visible.length}
        aria-label={t('explore.comparison.open')}
      >
        <ChatThreadHeader
          title={
            <>
              {t('explore.comparison.open')}{' '}
              <span className="ml-space-xs text-xs font-normal text-fg-subtle">
                {t('explore.comparison.temporary')}
              </span>
            </>
          }
          identity={appId ? appName : undefined}
          actions={
            <>
              {next && ready && focus === undefined && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t('explore.comparison.add')}
                  disabled={running}
                  onClick={() => {
                    comparison.choose(columns.length, next)
                    setSelected(columns.length)
                  }}
                >
                  <Plus aria-hidden />
                  <span className="max-sm:sr-only">
                    {t('explore.comparison.add')}
                  </span>
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t('explore.comparison.leave')}
                onClick={() => (draft || !empty ? setLeaving(true) : onClose())}
              >
                <X aria-hidden />
                <span className="max-sm:sr-only">
                  {t('explore.comparison.exit')}
                </span>
              </Button>
            </>
          }
        />
        {!ready ? (
          <div className="m-auto flex max-w-md flex-col items-center gap-space-md p-space-lg text-center">
            {modelRequest.error ? (
              <>
                <p role="alert" className="text-fg-muted">
                  {modelRequest.error}
                </p>
                <Button
                  variant="outline"
                  disabled={modelRequest.loading}
                  onClick={() => void modelRequest.onRetry?.()}
                >
                  {t('common.retry')}
                </Button>
              </>
            ) : (
              <>
                <p className="text-fg-muted">
                  {t('explore.comparison.needModels')}
                </p>
                <Button asChild variant="outline">
                  <Link to="/settings/model-providers">
                    {t('chat.modelSelector.configureAction')}
                  </Link>
                </Button>
              </>
            )}
          </div>
        ) : (
          <div
            className={cn(
              'comparison-body mx-auto flex min-h-0 w-full flex-1 flex-col',
              empty && 'comparison-empty overflow-y-auto',
            )}
          >
            {empty && (
              <div className="comparison-intro px-space-lg text-center">
                <h2 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                  {t('explore.comparison.title')}
                </h2>
                <p className="mx-auto mt-space-sm max-w-lg text-sm leading-relaxed text-fg-muted">
                  {t('explore.comparison.intro')}
                </p>
              </div>
            )}
            <div
              className={cn(
                'comparison-heading shrink-0',
                !empty && 'border-b border-line-subtle',
              )}
            >
              {focus === undefined && comparison.canRemove && (
                <div className="comparison-tabs mx-space-base items-center gap-space-xs py-space-xs">
                  <SegmentedControl
                    aria-label={t('explore.comparison.view')}
                    fullWidth
                    className="min-w-0 flex-1"
                    itemClassName="h-auto min-h-10 min-w-0 basis-0 px-space-xs py-space-xs"
                    value={String(active)}
                    onValueChange={(id) => setSelected(Number(id))}
                    options={columns.map(({ model }, index) => ({
                      value: String(index),
                      label: (
                        <span
                          className="comparison-tab flex min-w-0 items-center justify-center gap-x-space-xs gap-y-space-2xs"
                          title={model.label}
                        >
                          <ProviderLogo provider={model.provider} size="xs" />
                          <span className="comparison-tab-name line-clamp-2 wrap-anywhere whitespace-normal">
                            {model.label}
                          </span>
                          <ComparisonStatus phase={statuses[index]} compact />
                        </span>
                      ),
                    }))}
                  />
                  <ComparisonModelPicker
                    key={columns[active].branch}
                    compact
                    {...{ comparison, providers }}
                    index={active}
                    defaultTemperature={
                      settings.temperatureEnabled
                        ? settings.temperature
                        : undefined
                    }
                  />
                </div>
              )}
              <div className="comparison-row">
                {visible.map(({ index, column }) => (
                  <div
                    key={column.branch}
                    className="comparison-cell py-space-sm"
                    data-show={active === index}
                  >
                    <ComparisonModelPicker
                      {...{ comparison, providers, index }}
                      defaultTemperature={
                        settings.temperatureEnabled
                          ? settings.temperature
                          : undefined
                      }
                    />
                  </div>
                ))}
              </div>
              {!comparison.usable.every(Boolean) && (
                <p
                  role="alert"
                  className="pb-space-xs text-center text-sm text-warning-fg"
                >
                  {t('explore.comparison.unavailable')}
                </p>
              )}
            </div>
            {!empty && (
              <div
                ref={scroller}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
                data-comparison-transcript
              >
                <div ref={content} className="divide-y divide-line-subtle">
                  {turns.map(({ question, answers }, turn) => {
                    if (focus !== undefined && !answers[focus]) return null
                    return (
                      <section
                        key={question.id}
                        className="pt-space-lg pb-space-base"
                      >
                        <div className="comparison-question mx-auto mb-space-lg w-fit max-w-2xl rounded-radius-xl bg-fill-muted px-space-base py-space-sm">
                          <p className="text-sm leading-relaxed whitespace-pre-wrap text-fg">
                            {question.content}
                          </p>
                          <ExploreMessageAttachments files={question.files} />
                        </div>
                        <div className="comparison-row items-stretch">
                          {visible.map(({ index, column }) => (
                            <div
                              key={column.branch}
                              className="comparison-cell"
                              data-show={active === index}
                            >
                              <ComparisonColumn
                                answer={answers[index]}
                                branch={column.branch}
                                index={index}
                                turn={turn}
                                latest={comparison.latest(index, turn)}
                                available={comparison.usable[index]}
                                stop={comparison.stop}
                                replay={comparison.replay}
                                onContinue={
                                  focus === undefined &&
                                  !running &&
                                  comparison.canRemove
                                    ? continueHere
                                    : undefined
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    )
                  })}
                </div>
              </div>
            )}
            <div
              className={cn(
                'relative shrink-0 px-space-md',
                empty ? 'mb-auto pb-space-lg' : 'pt-space-sm pb-space-sm',
              )}
            >
              {/* Keep jump controls out of the last reply's action row on narrow screens. */}
              {!empty && (
                <div className="mb-space-sm flex min-h-[var(--control-height-sm)] flex-wrap items-center justify-center gap-space-xs">
                  {above && (
                    <Button
                      type="button"
                      className="rounded-full shadow-sm"
                      size="sm"
                      variant="outline"
                      onClick={back}
                    >
                      <ArrowUp aria-hidden />
                      {t('explore.comparison.back')}
                    </Button>
                  )}
                  {away && (
                    <Button
                      type="button"
                      className="rounded-full shadow-sm"
                      size="sm"
                      variant="outline"
                      onClick={jump}
                    >
                      <ArrowDown aria-hidden />
                      {t('explore.comparison.jump')}
                    </Button>
                  )}
                </div>
              )}
              <ComparisonComposer
                inputRef={input}
                comparison={comparison}
                canSearch={canSearch}
                defaultDepth={defaultDepth}
                internetAvailable={internetAvailable}
                onDraftChange={setDraft}
              />
            </div>
          </div>
        )}
        <ConfirmDialog
          open={!!comparison.removing}
          onOpenChange={(open) => {
            if (!open) comparison.cancelRemoval()
          }}
          title={t('explore.comparison.removeTitle')}
          description={t('explore.comparison.removeText')}
          confirmLabel={t('explore.comparison.remove')}
          variant="destructive"
          confirmDisabled={running}
          onConfirm={() => {
            comparison.confirmRemoval()
            input.current?.focus()
          }}
        >
          <p className="text-sm font-medium wrap-anywhere">
            {comparison.removing?.model.label}
          </p>
        </ConfirmDialog>
        <ConfirmDialog
          open={leaving}
          onOpenChange={setLeaving}
          title={t('explore.comparison.leaveTitle')}
          description={t('explore.comparison.leaveText')}
          confirmLabel={t('explore.comparison.leave')}
          onConfirm={onClose}
        />
      </section>
    </ChatWorkspace>
  )
}

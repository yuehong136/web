import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useStore } from 'zustand'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowUp,
  CheckCheck,
  CheckCircle2,
  Flag,
  MessageCircle,
  Pencil,
  Reply,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import type { Feedback, PostNote, ScreenInfo } from '@/api/creative-reviews'
import { newId } from '@/api/creative'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { dateTime, Problem, Tool, useText } from './common'
import {
  atFrame,
  hasDraft,
  notePayload,
  stamp,
  type ScreenStore,
} from './screening-model'
import { StudioList } from './studio-list'
import styles from './screening-notes.css?inline'

export type Discussion = {
  store: ScreenStore
  target?: string
  screen: ScreenInfo
  guest: boolean
  edit: boolean
  roots: Feedback[]
  replies: Map<string, Feedback[]>
  add: (body: PostNote, key: string) => Promise<Feedback>
  resolve?: (n: Feedback) => Promise<Feedback>
  sync: () => Promise<unknown>
}
function Author({ item }: { item: Feedback }) {
  const tx = useText()
  return (
    <div className="rv-by">
      <strong>{item.author || tx('rvStudio')}</strong>
      {item.guest && <span>{tx('rvExternal')}</span>}
      <time dateTime={item.created_at}>{dateTime(item.created_at)}</time>
    </div>
  )
}
function Anchor({ store, board }: { store: ScreenStore; board: boolean }) {
  const tx = useText()
  const frame = useStore(store, (s) => s.range?.start ?? s.frame)
  const range = useStore(store, (s) => s.range)
  if (board) return <span>{tx('board')}</span>
  return (
    <button
      type="button"
      title={tx('rvAnchor')}
      onClick={() => store.getState().seek(frame)}
    >
      <code>{stamp(range ?? atFrame(frame))}</code>
    </button>
  )
}
function Composer({
  discussion,
  input,
  onPost,
}: {
  discussion: Discussion
  input: RefObject<HTMLTextAreaElement | null>
  onPost: () => void
}) {
  const { store, guest, add, sync, screen, roots, edit } = discussion
  const tx = useText()
  const dirty = useStore(store, hasDraft)
  const body = useStore(store, (s) => s.body)
  const reply = useStore(store, (s) => s.reply)
  const marks = useStore(store, (s) => s.marks.length)
  const required = useStore(store, (s) => s.blocking)
  const span = useStore(
    store,
    (s) => !!s.range && s.range.end - s.range.start > 1,
  )
  const closed = reply && !roots.some((n) => n.id === reply.id && !n.resolved)
  const prior = useRef<{ payload: string; key: string } | null>(null)
  const post = useMutation({
    mutationFn: async () => {
      const data = notePayload(store.getState(), guest)
      const payload = JSON.stringify(data)
      if (prior.current?.payload !== payload)
        prior.current = { payload, key: newId() }
      return add(data, prior.current.key)
    },
    gcTime: 0,
    retry: false,
    onSuccess: async (item) => {
      prior.current = null
      await sync()
      store.getState().clear()
      store.setState({ selected: item.thread_id ?? item.id })
      onPost()
    },
    onError: () => void sync(),
    onSettled: () => store.setState({ posting: false }),
  })
  const send = () => {
    if (!edit || closed || !body.trim() || store.getState().posting) return
    store.setState({ posting: true })
    post.mutate()
  }
  const pending = post.isPending
  const frozen = screen.state === 'approved' || screen.state === 'published'
  if (!edit && !dirty)
    return (
      <small className="rv-readonly">
        {tx(frozen ? 'rvClosed' : 'rvRead')}
      </small>
    )
  const hint = tx(
    reply
      ? 'rvWriteReply'
      : screen.kind === 'board'
        ? 'rvWriteBoard'
        : span
          ? 'rvWriteSpan'
          : 'rvWrite',
  )
  const audience = reply?.shared ? 'rvPublic' : 'rvInternal'
  return (
    <div className="rv-compose">
      <Problem reason={post.error} dismiss={post.reset} />
      {closed && <p role="alert">{tx('rvThreadClosed')}</p>}
      {reply && (
        <div className="rv-response">
          <Reply />
          <strong>
            {tx('rvReplyTo', { name: reply.author || tx('rvStudio') })}
          </strong>
          <span>{reply.body}</span>
        </div>
      )}
      <div className="rv-tag">
        {discussion.target && <strong>{discussion.target}</strong>}
        <Anchor store={store} board={screen.kind === 'board'} />
        {!!marks && <span>{tx('rvMarks', { n: marks })}</span>}
        {dirty && (
          <Tool
            label={tx('rvDiscard')}
            disabled={pending}
            onClick={() => {
              store.getState().clear()
              post.reset()
            }}
          >
            <X />
          </Tool>
        )}
      </div>
      <Textarea
        variant="chat"
        ref={input}
        rows={2}
        maxLength={2000}
        value={body}
        readOnly={pending || !edit}
        aria-label={hint}
        placeholder={hint}
        onFocus={() => store.getState().freeze()}
        onChange={(e) => {
          store.getState().freeze()
          store.setState({ body: e.target.value })
        }}
        onKeyDown={(e) => {
          if (
            e.key === 'Enter' &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault()
            if (!e.repeat) send()
          }
        }}
      />
      <footer>
        {!guest && !reply && (
          <Tool
            label={tx('rvBlock')}
            active={required}
            disabled={pending || !edit}
            onClick={() => {
              store.getState().freeze()
              store.setState({ blocking: !required })
            }}
          >
            <Flag className={required ? 'text-danger-fg' : ''} />
          </Tool>
        )}
        {guest ? (
          <span>{body.length || 0} / 2000</span>
        ) : (
          <span data-critical={required || reply?.shared}>
            {tx(required ? 'rvBlock' : audience)}
          </span>
        )}
        <Button
          size="icon-sm"
          aria-label={tx(reply ? 'rvReply' : 'rvSend')}
          title={tx(reply ? 'rvReply' : 'rvSend')}
          disabled={!body.trim() || !!closed || !edit}
          loading={pending}
          onClick={send}
        >
          <ArrowUp />
        </Button>
        <output className="sr-only">
          {pending ? tx('rvPosting') : post.isSuccess ? tx('rvSent') : ''}
        </output>
      </footer>
    </div>
  )
}
type Filter = 'rvTodo' | 'rvDone' | 'rvAll'
export function NotesDock({
  discussion,
  reveal,
  ref,
}: {
  discussion: Discussion
  reveal: () => void
  ref: React.Ref<{ reset: () => void; focus: () => void }>
}) {
  const { store, screen, edit, roots, replies, resolve, sync } = discussion
  const tx = useText()
  const [filter, change] = useState<Filter>('rvAll')
  const [search, find] = useState<string | null>(null)
  const chosen = useStore(store, (s) => s.selected)
  const busy = useStore(store, (s) => s.posting)
  const writing = useStore(store, hasDraft)
  const input = useRef<HTMLTextAreaElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const status = useMutation({
    mutationFn: async (n: Feedback) => resolve!(n),
    retry: false,
    gcTime: 0,
    onSettled: async () => {
      await sync()
    },
  })
  useEffect(() => {
    if (search === '') field.current?.focus()
  }, [search])
  const open = useEffectEvent(reveal)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() !== 'c' ||
        e.isComposing ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.defaultPrevented ||
        !(e.target instanceof HTMLElement) ||
        e.target.closest(
          'input:not([type=range]),textarea,select,[contenteditable=true],[role=combobox]',
        ) ||
        document.querySelector('[role=dialog],[role=alertdialog],dialog[open]')
      )
        return
      if (!input.current || input.current.readOnly) return
      e.preventDefault()
      open()
      requestAnimationFrame(() => input.current?.focus())
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const todo = roots.filter((n) => !n.resolved).length
  const needle = search?.trim().toLocaleLowerCase()
  const entries = roots.filter(
    (n) =>
      (filter === 'rvAll' || n.resolved === (filter === 'rvDone')) &&
      (!needle ||
        [n, ...(replies.get(n.id) ?? [])].some((r) =>
          (r.author + ' ' + r.body).toLocaleLowerCase().includes(needle),
        )),
  )
  const reset = () => {
    change('rvAll')
    find(null)
  }
  useImperativeHandle(ref, () => ({
    reset,
    focus: () => input.current?.focus(),
  }))
  const empty = !roots.length
  const board = screen.kind === 'board'
  return (
    <div className="rv-notes">
      <style>{styles}</style>
      {!!roots.length && (
        <>
          <div className="rv-filter">
            <SegmentedControl
              aria-label={tx('rvFilter')}
              value={filter}
              size="sm"
              onValueChange={change}
              options={[
                { value: 'rvAll', label: tx('rvAll') + ' ' + roots.length },
                { value: 'rvTodo', label: tx('rvTodo') + ' ' + todo },
                { value: 'rvDone', label: tx('rvDone') },
              ]}
            />
            <Tool
              label={tx('rvToggleFind')}
              active={search !== null}
              onClick={() => find(search === null ? '' : null)}
            >
              {search === null ? <Search /> : <X />}
            </Tool>
          </div>
          {search !== null && (
            <div className="rv-find">
              <Input
                ref={field}
                inputSize="sm"
                type="search"
                aria-label={tx('rvFind')}
                placeholder={tx('rvFind')}
                value={search}
                onChange={(e) => find(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') find(null)
                }}
              />
            </div>
          )}
        </>
      )}
      <Problem reason={status.error} dismiss={status.reset} />
      {entries.length ? (
        <StudioList
          className="rv-threads"
          label={tx('rvNotes')}
          active={entries.findIndex((n) => n.id === chosen)}
          count={entries.length}
          estimate={148}
          rowKey={(i) => entries[i].id}
          reset={filter + search}
          navigate
        >
          {(i) => {
            const n = entries[i]
            const active = n.id === chosen
            return (
              <article
                className="rv-thread"
                data-active={active}
                data-resolved={n.resolved}
              >
                <Author item={n} />
                <button
                  className="rv-note-link"
                  type="button"
                  onClick={() => store.getState().jump(n)}
                  aria-pressed={active}
                >
                  <span className="rv-tag">
                    {board ? (
                      <span>{tx('board')}</span>
                    ) : (
                      <code>{stamp(n)}</code>
                    )}
                    {!!n.marks.length && (
                      <span aria-label={tx('rvMarks', { n: n.marks.length })}>
                        <Pencil />
                        {n.marks.length}
                      </span>
                    )}
                    {n.resolved ? (
                      <span className="rv-done">
                        <CheckCheck />
                        {tx('rvDone')}
                      </span>
                    ) : (
                      n.blocking && (
                        <span className="rv-critical">
                          <Flag />
                          {tx('rvMust')}
                        </span>
                      )
                    )}
                  </span>
                  <span className="rv-body">{n.body}</span>
                </button>
                {replies.get(n.id)?.map((r) => (
                  <div className="rv-answer" key={r.id}>
                    <Author item={r} />
                    <p className="rv-body">{r.body}</p>
                  </div>
                ))}
                {edit && (
                  <footer>
                    {!n.resolved && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={writing || busy}
                        title={writing ? tx('rvOnlyReply') : undefined}
                        onClick={() => {
                          store.getState().jump(n, true)
                          input.current?.focus()
                        }}
                      >
                        <Reply />
                        {tx('rvReply')}
                      </Button>
                    )}
                    {resolve && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={status.isPending || busy}
                        onClick={() => status.mutate(n)}
                      >
                        {n.resolved ? <RotateCcw /> : <CheckCircle2 />}
                        {tx(n.resolved ? 'rvRestore' : 'rvResolve')}
                      </Button>
                    )}
                  </footer>
                )}
              </article>
            )
          }}
        </StudioList>
      ) : (
        <div className="rv-note-empty">
          <MessageCircle />
          <strong>
            {tx(
              empty
                ? edit
                  ? board
                    ? 'rvAddImg'
                    : 'rvAddFirst'
                  : 'rvNoNotes'
                : filter === 'rvTodo' && !needle
                  ? 'rvNoOpen'
                  : 'rvNoResult',
            )}
          </strong>
          {empty && edit ? (
            <p>{tx(board ? 'rvGuideImg' : 'rvGuide')}</p>
          ) : (
            !empty && (
              <Button variant="ghost" size="sm" onClick={reset}>
                {tx('rvAll')}
              </Button>
            )
          )}
        </div>
      )}
      <Composer discussion={discussion} input={input} onPost={reset} />
    </div>
  )
}

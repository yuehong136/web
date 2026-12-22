import { useId, useRef, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronRight,
  FileText,
  Focus,
  Search,
  Sparkles,
  Type,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { skillUse } from '@/api/skill-use'
import {
  methodKey,
  type MethodHit,
  type MethodHost,
  type MethodOptions,
  type MethodSearch,
  type MethodUse,
} from '@/api/skill-use-contract'
import {
  methodIssue,
  skillName,
  sourceChecks,
  useMethodOwner,
  useSkillText,
} from './model'

type Source = Pick<MethodSearch, 'provider' | 'space_id'> & { label: string }
function useSources(o: MethodOptions) {
  const tx = useSkillText()
  const sources: Source[] = []
  if (o.studio) sources.push({ label: tx('studio'), provider: 'studio' })
  for (const s of o.spaces)
    sources.push({
      label: tx(s.provider) + ' · ' + s.name,
      provider: s.provider,
      space_id: s.id,
    })
  return sources
}
function Hit({
  item,
  active,
  selected,
  choose,
}: {
  item: MethodHit
  active: boolean
  selected: boolean
  choose: () => void
}) {
  const tx = useSkillText()
  const { tool, space, address, version, description } = item
  const Icon =
    tool === 'camera/1' ? Focus : tool === 'title/1' ? Type : FileText
  const kind =
    tool === 'camera/1' ? 'camera' : tool === 'title/1' ? 'titles' : 'document'
  return (
    <button
      type="button"
      className="mu-hit"
      aria-current={active ? 'true' : undefined}
      onClick={choose}
    >
      <span className="mu-badge">
        <Icon aria-hidden />
      </span>
      <span>
        <strong dir="auto">{skillName(tx, address, item.name)}</strong>
        <small>
          {tx(kind)} ·{' '}
          {address.provider === 'studio' &&
          (space === 'team' || space === 'private' || space === 'builtin')
            ? tx(space)
            : space}
          {version ? ' · v' + version : null}
        </small>
        {description && (
          <span className="mu-sub" dir="auto">
            {description}
          </span>
        )}
      </span>
      {selected ? (
        <Check aria-label={tx('attached')} />
      ) : (
        <ChevronRight aria-hidden />
      )}
    </button>
  )
}
type Props = {
  host: MethodHost
  options: MethodOptions
  goal: string
  uses: MethodUse[]
  active: string
  choose: (item: MethodHit | null, implicit: boolean) => void
}
export function MethodSearchList({
  host,
  options,
  goal,
  uses,
  active,
  choose,
}: Props) {
  const tx = useSkillText()
  const owner = useMethodOwner()
  const id = useId()
  const sources = useSources(options)
  const [index, setIndex] = useState(0)
  const [{ query, implicit, step }, setQuery] = useState({
    query: '',
    implicit: false,
    step: 0,
  })
  const [input, setInput] = useState('')
  const source = sources[index]
  const field = useRef<HTMLInputElement>(null)
  function search(value: string, auto = false) {
    const query = Array.from(value.trim()).slice(0, 256).join('')
    setInput(auto ? '' : value)
    setQuery((prev) => ({ query, implicit: auto, step: prev.step + 1 }))
    choose(null, false)
  }
  // Query text can be a project goal. Never put its content into the cache key.
  const q = useInfiniteQuery({
    enabled: !!owner && !!source,
    queryKey: [
      'method-use',
      owner,
      id,
      host,
      source?.provider,
      source?.space_id,
      step,
    ],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) =>
      skillUse.discover(
        {
          host,
          provider: source.provider,
          space_id: source.space_id,
          query,
          implicit,
          offset: pageParam,
        },
        signal,
      ),
    getNextPageParam: (p) => p.next,
    retry: false,
    ...sourceChecks(source?.provider === 'knowledge'),
    gcTime: 0,
  })
  if (!source) return <p>{tx('noSource')}</p>
  const hits = new Map(
    !q.isError
      ? q.data?.pages.flatMap((p) =>
          p.items.map((item) => [methodKey(item.address), item] as const),
        )
      : undefined,
  )
  const clear = () => {
    search('')
    field.current?.focus()
  }
  return (
    <div className="mu-find">
      <div className="mu-inputs">
        <Select
          value={String(index)}
          onValueChange={(v) => {
            setIndex(Number(v))
            search('')
          }}
        >
          <SelectTrigger aria-label={tx('scope')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sources.map((s, i) => (
              <SelectItem
                key={s.provider + '/' + (s.space_id ?? '')}
                value={String(i)}
              >
                <span className="block min-w-0 truncate" title={s.label}>
                  {s.label}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <form
          role="search"
          className="mu-search"
          onSubmit={(e) => {
            e.preventDefault()
            e.stopPropagation()
            search(input)
          }}
        >
          <Input
            ref={field}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                (e.nativeEvent.isComposing || e.keyCode === 229)
              )
                e.preventDefault()
            }}
            inputSize="sm"
            value={input}
            maxLength={256}
            autoComplete="off"
            aria-label={tx('search')}
            placeholder={tx('search')}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            aria-label={tx('search')}
          >
            <Search />
          </Button>
        </form>
        {query ? (
          <div className="mu-filter">
            <span dir="auto" title={query}>
              {implicit ? tx('recommended') : query}
            </span>
            <Button type="button" size="sm" variant="ghost" onClick={clear}>
              {tx('clear')}
            </Button>
          </div>
        ) : (
          options.suggest &&
          source.provider !== 'knowledge' &&
          !!goal.trim() && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="mu-suggest"
              onClick={() => search(goal, true)}
            >
              <Sparkles />
              {tx('useGoal')}
            </Button>
          )
        )}
        {implicit && <small>{tx('matchNote')}</small>}
      </div>
      <div className="mu-list">
        {q.isPending && <output>{tx('busy')}</output>}
        {Array.from(hits).map(([key, item]) => (
          <Hit
            key={key}
            active={active === key}
            selected={uses.some((u) => methodKey(u.pin) === key)}
            item={item}
            choose={() => choose(item, implicit)}
          />
        ))}
        {q.isError ? (
          <div role="alert">
            {tx(methodIssue(q.error))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void q.refetch()}
            >
              {tx('retry')}
            </Button>
          </div>
        ) : !hits.size && !q.isPending ? (
          <div className="mu-note">
            <strong>{tx(query ? 'noHits' : 'empty')}</strong>
            <small>{tx('other')}</small>
          </div>
        ) : (
          q.hasNextPage && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={q.isFetching}
              onClick={() => void q.fetchNextPage()}
            >
              {tx('more')}
            </Button>
          )
        )}
      </div>
    </div>
  )
}

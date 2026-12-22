import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Files,
  Search,
  X,
} from 'lucide-react'
import {
  compiledMethods,
  type CompiledDesk,
  type MethodOrigin,
  type MethodCitation,
} from '@/api/compiled-methods'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { useMethodOwner } from '@/components/skill-use/model'
import { issue, useAuthorText } from './method-model'

export function Passage({
  citation: c,
  source,
}: {
  citation: MethodCitation
  source: CompiledDesk['source']
}) {
  const tx = useAuthorText()
  return (
    <div className="km-quote">
      <p dir="auto">{c.excerpt}</p>
      {c.truncated && <small>{tx('cut')}</small>}
      <small dir="auto">
        {source.documents.find((d) => d.id === c.source.document)?.name} ·{' '}
        <code title={c.source.digest}>#{c.source.digest.slice(0, 8)}</code>
      </small>
    </div>
  )
}
type Props = {
  target: number
  origin: MethodOrigin
  source: CompiledDesk['source']
  current?: MethodCitation
  onCite: (value: MethodCitation) => void
  panel: string
  onRefresh: () => void
}
export function MethodPassages({
  source,
  origin,
  target,
  current,
  onCite,
  panel,
  onRefresh,
}: Props) {
  const tx = useAuthorText()
  const scope = useId()
  const owner = useMethodOwner()
  const [doc, setDoc] = useState(
    current?.source.document ?? source.documents[0].id,
  )
  const [text, setText] = useState('')
  const [{ filter, page, attempt }, setPage] = useState({
    filter: '',
    page: 1,
    attempt: 0,
  })
  const q = useQuery({
    queryKey: [
      'compiled-method',
      owner,
      scope,
      source.source,
      doc,
      page,
      attempt,
    ],
    queryFn: ({ signal }) =>
      compiledMethods.fragments(
        origin,
        doc,
        source.source,
        page,
        filter,
        signal,
      ),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    retry: false,
  })
  function search(value: string) {
    const next = value.trim()
    setText(value)
    setPage({ filter: next, page: 1, attempt: attempt + 1 })
  }
  const item = q.isError ? undefined : q.data
  return (
    <section className="km-stack km-source" aria-label={tx('source')}>
      <div className="km-heading">
        <h3 id={panel} tabIndex={-1}>
          <Files />
          {tx('source')}
        </h3>
        <span>{tx('rule', { n: target + 1 })}</span>
      </div>
      <Select
        value={doc}
        onValueChange={(next) => {
          setDoc(next)
          search('')
        }}
      >
        <SelectTrigger aria-label={tx('sourceDoc')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {source.documents.map((d) => (
            <SelectItem key={d.id} value={d.id}>
              {d.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <form
        className="km-search"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          search(text)
        }}
      >
        <Input
          value={text}
          placeholder={tx('query')}
          aria-label={tx('query')}
          maxLength={160}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.nativeEvent.isComposing)
              e.preventDefault()
          }}
        />
        {filter && (
          <Button
            size="icon"
            variant="ghost"
            type="button"
            aria-label={tx('reset')}
            onClick={() => search('')}
          >
            <X />
          </Button>
        )}
        <Button
          size="icon"
          variant="outline"
          type="submit"
          aria-label={tx('search')}
        >
          <Search />
        </Button>
      </form>
      {q.isPending && <output>{tx('wait')}</output>}
      {q.isError && (
        <div role="alert">
          <p>{tx(issue(q.error))}</p>
          <Button type="button" size="sm" variant="outline" onClick={onRefresh}>
            {tx('retry')}
          </Button>
        </div>
      )}
      {item?.items.length === 0 && <p>{tx('none')}</p>}
      {item?.items.map((c) => {
        const selected =
          current?.source.chunk === c.source.chunk &&
          current.source.document === doc &&
          current.source.digest === c.source.digest
        return (
          <div
            className="km-excerpt"
            data-selected={selected}
            key={c.source.chunk}
          >
            <Passage citation={c} source={source} />
            <Button
              variant={selected ? 'ghost' : 'outline'}
              size="sm"
              type="button"
              onClick={() => onCite(c)}
            >
              {selected ? <Check /> : <ArrowDownLeft />}
              {selected ? tx('cited') : tx('use', { n: target + 1 })}
            </Button>
          </div>
        )
      })}
      {item && (page > 1 || item.more) && (
        <div className="km-heading">
          <Button
            size="icon"
            type="button"
            variant="ghost"
            disabled={page <= 1}
            aria-label={tx('prev')}
            onClick={() => setPage({ filter, attempt, page: page - 1 })}
          >
            <ChevronLeft />
          </Button>
          <span>{page}</span>
          <Button
            size="icon"
            type="button"
            variant="ghost"
            disabled={!item.more || page >= 1000}
            aria-label={tx('next')}
            onClick={() => setPage({ filter, attempt, page: page + 1 })}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
    </section>
  )
}

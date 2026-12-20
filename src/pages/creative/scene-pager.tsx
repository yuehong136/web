import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Tool, useText } from './common'

type Props = {
  index: number
  pages: number
  count?: number
  turn: (page: number) => void
}

// Keep zero-based offsets in the editor and let creators type the page they see.
export function ScenePager({ index: i, pages, count, turn }: Props) {
  const tx = useText()
  if (pages <= 1) return null
  return (
    <div className="cs-target-pager">
      <Tool
        label={tx(count === undefined ? 'overviewPrev' : 'targetLess')}
        disabled={i === 0}
        onClick={() => turn(i - 1)}
      >
        <ChevronLeft />
      </Tool>
      {count !== undefined && (
        <small>{tx('targetResults', { n: count })}</small>
      )}
      <div>
        <Input
          key={i}
          type="text"
          inputMode="numeric"
          inputSize="sm"
          defaultValue={i + 1}
          aria-label={tx('targetPage')}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
          onBlur={(e) => {
            const n = Number(e.currentTarget.value)
            if (Number.isInteger(n) && n > 0 && n <= pages) turn(n - 1)
            else e.currentTarget.value = String(i + 1)
          }}
        />
        <small> / {pages}</small>
      </div>
      <Tool
        label={tx(count === undefined ? 'overviewNext' : 'targetMore')}
        disabled={i + 1 === pages}
        onClick={() => turn(i + 1)}
      >
        <ChevronRight />
      </Tool>
    </div>
  )
}

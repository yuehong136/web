import type { CollectionView } from '@/components/patterns'
import { cn } from '@/lib/utils'

const TONES = [
  'bg-avatar-1-bg',
  'bg-avatar-5-bg',
  'bg-avatar-7-bg',
  'bg-avatar-3-bg',
  'bg-avatar-6-bg',
  'bg-avatar-2-bg',
]

const Bar = ({ className }: { className: string }) => (
  <span className={cn('block skeleton-shimmer rounded-radius-sm', className)} />
)

const Tile = ({ index, className }: { index: number; className: string }) => (
  <span
    className={cn(
      'shrink-0 opacity-70',
      TONES[index % TONES.length],
      className,
    )}
  />
)

const times = (count: number) => Array.from({ length: count }, (_, i) => i)

const CardGrid = ({ count }: { count: number }) => (
  <div
    aria-hidden="true"
    className="grid grid-cols-[repeat(auto-fill,minmax(min(17.5rem,100%),1fr))] gap-space-base p-space-md"
  >
    {times(count).map((index) => (
      <div
        key={index}
        data-slot="agent-card-skeleton"
        className="flex min-w-0 flex-col gap-space-sm rounded-radius-xl border border-line-subtle bg-surface p-space-md"
      >
        <div className="flex items-start gap-space-sm">
          <Tile index={index} className="size-10 rounded-radius-lg" />
          <div className="flex flex-1 flex-col gap-space-sm pt-space-xs">
            <Bar className="h-3.5 w-1/2" />
            <Bar className="h-3 w-1/3" />
          </div>
        </div>
        <div className="flex min-h-[2lh] flex-col justify-around text-sm">
          <Bar className="h-3 w-full" />
          <Bar className="h-3 w-2/3" />
        </div>
        <Bar className="h-5.5 w-20" />
        <div className="flex min-h-[1lh] items-center gap-space-xs border-t border-line-subtle pt-space-sm text-xs">
          <Tile index={index + 3} className="size-4 rounded-full" />
          <Bar className="h-3 w-24" />
        </div>
      </div>
    ))}
  </div>
)

/** The same for the template gallery: a featured section and the rest. */
export const TemplateSkeleton = ({ label }: { label: string }) => (
  <div aria-busy="true" className="w-full flex-1 self-stretch">
    <output className="sr-only">{label}</output>
    {times(2).map((section) => (
      <div key={section}>
        <div className="px-space-md pt-space-md text-sm">
          <div className="flex h-[1lh] items-center">
            <Bar className="h-3.5 w-28" />
          </div>
        </div>
        <CardGrid count={6} />
      </div>
    ))}
  </div>
)

/**
 * The first load of the list, line for line as tall as the cards and rows of
 * `AgentCollection`, so they take its place without moving anything.
 */
export function AgentSkeleton({
  view,
  label,
}: {
  view: CollectionView
  label: string
}) {
  return (
    <div aria-busy="true" className="w-full flex-1 self-stretch">
      <output className="sr-only">{label}</output>
      {view === 'grid' ? (
        <CardGrid count={8} />
      ) : (
        <div aria-hidden="true">
          <div className="min-h-[var(--control-height-sm)] border-b border-line-subtle" />
          {times(10).map((index) => (
            <div
              key={index}
              data-slot="agent-row-skeleton"
              className="flex min-h-[calc(var(--control-height-sm)+2*var(--space-sm)+1px)] items-center gap-space-base border-b border-line-subtle px-space-md py-space-sm"
            >
              <Tile index={index} className="size-6 rounded-radius-sm" />
              <Bar className="h-3.5 w-2/5 max-w-72" />
              <span className="flex-1" />
              <Bar className="h-3 w-16" />
              <Bar className="hidden h-3 w-40 md:block" />
              <span className="w-[var(--control-height-sm)]" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

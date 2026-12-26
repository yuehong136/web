import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { playExit } from '@/components/ui/exit-picture'
import { dockMotionClass } from '@/components/ui/overlay-motion'
import { cn } from '@/lib/utils'

/** The editor over the chunk list, so the source beside it stays in view. */
export function ChunkEditDock({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const dock = ref.current
    return () => {
      if (dock) playExit(dock)
    }
  }, [])
  return (
    <section
      ref={ref}
      aria-label={label}
      data-slot="chunk-edit-dock"
      className={cn('absolute inset-0 z-20 bg-surface', dockMotionClass)}
    >
      {children}
    </section>
  )
}

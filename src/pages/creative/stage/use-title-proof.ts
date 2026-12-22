import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import { newId } from '@/api/creative'
import type { Scenes } from '@/api/creative-exchange'
import { jobs } from '@/api/creative-jobs'
import { useObjectUrl } from '@/pages/creative/media'

type Title = NonNullable<Scenes['title']>

export function useTitleProof(
  owner: string,
  pid: string,
  revision: string,
  title: Title | null,
) {
  const [ticket, setTicket] = useState<{ key: string; fields: Title }>()
  const name = title?.name,
    caption = title?.caption
  // An opaque ticket keeps draft text out of query keys. Detach from
  // the previous request immediately, even while the next is debouncing.
  useEffect(() => {
    if (!name || !caption) return
    const timer = window.setTimeout(() => {
      const key = newId()
      setTicket((last) =>
        last?.fields.name === name && last.fields.caption === caption
          ? last
          : { key, fields: { name, caption } },
      )
    }, 400)
    return () => window.clearTimeout(timer)
  }, [name, caption])
  const current =
    ticket && ticket.fields.name === name && ticket.fields.caption === caption
      ? ticket
      : undefined
  const proof = useQuery({
    queryKey: ['creative', owner, pid, 'title-proof', revision, current?.key],
    queryFn: ({ signal }) =>
      jobs.titlePreview(pid, revision, current!.fields, signal),
    enabled: !!current,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  })
  const url = useObjectUrl(current && proof.data)
  return {
    url,
    error: proof.error,
    canRetry:
      !!proof.error &&
      !(
        proof.error instanceof APIError &&
        proof.error.code === 'INVALID_STUDIO_TITLE'
      ),
    retry: proof.refetch,
    busy: !!name && !!caption && !url && !proof.isError,
  }
}

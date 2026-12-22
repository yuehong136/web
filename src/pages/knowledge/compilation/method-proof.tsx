import { useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileCheck2 } from 'lucide-react'
import { compiledMethods, type MethodOrigin } from '@/api/compiled-methods'
import { sourceChecks } from '@/components/skill-use/model'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { MethodReview } from './method-examples'
import { useAuthorText, detail, issue } from './method-model'

type Props = {
  origin: MethodOrigin
  owner: string
  expected: string
  onClose: () => void
  onManage: () => void
}

// A link from a host must never silently substitute the latest trial or edition.
export function MethodProof({
  origin,
  owner,
  expected,
  onClose,
  onManage,
}: Props) {
  const tx = useAuthorText()
  const id = useId()
  const desk = useQuery({
    queryKey: ['compiled-method', owner, id, origin],
    queryFn: ({ signal }) => compiledMethods.get(origin, signal),
    retry: false,
    gcTime: 0,
    ...sourceChecks(true),
  })
  const data = desk.isError ? undefined : desk.data
  const entry = detail(data?.active ?? null)
  const verified =
    data?.source.current &&
    entry?.status === 'current' &&
    entry.pin?.version_id === expected &&
    entry.examples.passed
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
    >
      <DialogContent modal size="2xl" className="km-dialog">
        <DialogHeader className="km-header">
          <DialogTitle>
            <span className="km-title">
              <FileCheck2 />
              {tx('evidence')}
              {verified && ' · v' + entry.version}
            </span>
          </DialogTitle>
          <DialogDescription>
            {verified ? data.source.label : tx('only')}
          </DialogDescription>
        </DialogHeader>
        {verified ? (
          <div className="km-body">
            <MethodReview item={entry} active={null} source={data.source} />
          </div>
        ) : desk.isPending ? (
          <output className="km-prompt">{tx('wait')}</output>
        ) : (
          <div className="km-prompt" role="alert">
            {tx(desk.isError ? issue(desk.error) : 'notCurrent')}
          </div>
        )}
        <footer className="km-footer">
          <div className="km-controls">
            <Button variant="outline" type="button" onClick={onClose}>
              {tx('close')}
            </Button>
            {data ? (
              <Button type="button" onClick={onManage}>
                {tx('manage')}
              </Button>
            ) : (
              desk.isError && (
                <Button type="button" onClick={() => void desk.refetch()}>
                  {tx('retry')}
                </Button>
              )
            )}
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  )
}

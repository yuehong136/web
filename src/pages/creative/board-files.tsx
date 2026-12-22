import { useId, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Download, Layers3 } from 'lucide-react'
import { creative } from '@/api/creative'
import type { Revision } from '@/api/creative-document'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Problem, useText } from '@/pages/creative/common'
import { download } from '@/pages/creative/download'
import { useSession } from '@/pages/creative/session'

type Format = 'psd' | 'ora'
export function BoardFiles({
  base,
  disabled,
}: {
  base: Revision
  disabled: boolean
}) {
  const tx = useText()
  const { pid, caps } = useSession()
  const [includeHidden, setHidden] = useState(false)
  const check = useId()
  const layers = base.document.board.layers
  const hidden = layers.filter((l) => !l.visible || !l.opacity).length
  const count = layers.length - (includeHidden ? 0 : hidden)
  const file = useMutation({
    mutationFn: async (kind: Format) => {
      const data = await creative.boardFile(pid, base.id, kind, includeHidden)
      download(data, 'Cairvo-v' + base.number + '.' + kind)
    },
    retry: false,
    meta: { errorFeedback: MutationErrorFeedback.Local },
  })
  return (
    <div className="cs-form">
      <div className="cs-line">
        <strong>{tx('pgLayerFiles')}</strong>
        <span className="cs-muted inline-flex items-center gap-space-xs">
          <Layers3 className="size-icon-sm" aria-hidden />
          {tx('pgPlaneCount', { n: count })}
        </span>
      </div>
      <p className="cs-muted">{tx('pgRasterHelp')}</p>
      {!!hidden && (
        <div className="flex items-center gap-space-sm">
          <Checkbox
            id={check}
            checked={includeHidden}
            onCheckedChange={(next) => {
              setHidden(next === true)
              file.reset()
            }}
            disabled={disabled || file.isPending}
          />
          <Label htmlFor={check}>{tx('pgKeepHidden', { n: hidden })}</Label>
        </div>
      )}
      <div className="cs-row">
        {caps.board_exports?.map((kind) => (
          <Button
            key={kind}
            type="button"
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={disabled || file.isPending || !count}
            loading={file.isPending && file.variables === kind}
            aria-label={tx('pgFileDownload', { format: kind.toUpperCase() })}
            onClick={() => file.mutate(kind)}
          >
            <Download />
            {kind.toUpperCase()}
          </Button>
        ))}
      </div>
      <Problem reason={file.error} />
    </div>
  )
}

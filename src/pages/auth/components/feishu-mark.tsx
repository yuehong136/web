import feishuMarkUrl from '@/assets/svg/chat-channel/feishu.svg?url&no-inline'
import { cn } from '@/lib/utils'

const SIZES = {
  sm: { className: 'size-3.5', px: 14 },
  md: { className: 'size-4.5', px: 18 },
} as const

/**
 * Feishu's mark (Lark uses the same one) on the sign-in screens, drawn from
 * the file the provider logos use for it. The shared `ProviderLogo` resolves
 * names through the model-provider registry, which would put the schema
 * library into the sign-in page's first load.
 */
export function FeishuMark({
  size = 'md',
  className,
}: {
  size?: keyof typeof SIZES
  className?: string
}) {
  const spec = SIZES[size]
  return (
    <span
      data-slot="feishu-mark"
      className={cn('inline-flex shrink-0', spec.className, className)}
      style={{ width: spec.px, height: spec.px }}
    >
      <img
        src={feishuMarkUrl}
        alt=""
        className="h-full w-full object-contain"
      />
    </span>
  )
}

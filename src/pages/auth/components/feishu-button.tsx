import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button, type ButtonProps } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import type { FeishuDomain } from '@/api/web-login'

/**
 * A button that starts (or restarts) a Feishu flow, with Feishu's mark.
 * Sized like mainstream provider sign-in buttons (Sign in with Google: an
 * 18px mark in a 40px button): large by default, the mark in its own
 * colours, never shrunk below the text it labels.
 */
export function FeishuButton({
  domain,
  busy = false,
  size = 'lg',
  children,
  ...props
}: ButtonProps & { domain: FeishuDomain; busy?: boolean }) {
  return (
    <Button disabled={busy} size={size} data-feishu-button={domain} {...props}>
      {busy ? (
        <Spinner size="sm" />
      ) : (
        // The label names the provider; the mark is decoration.
        <span aria-hidden="true" className="inline-flex">
          <ProviderLogo provider={domain} size="md" tile={false} />
        </span>
      )}
      {children}
    </Button>
  )
}

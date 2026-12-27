import { lazyPanel } from '@/components/ui/lazy-panel'
import { isPhone } from '@/hooks/use-media-query'

/**
 * `PhoneHeaderRow`, fetched on phones only. The title shows at once; the rest
 * of the row arrives with its code.
 */
export const PhoneRow = lazyPanel(
  async () => ({
    default: (await import('./phone-header-row')).PhoneHeaderRow,
  }),
  ({ title }) => (
    <h1 className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight text-fg">
      {title}
    </h1>
  ),
)
// The first head on a phone needs it, so it is fetched along with this module.
if (isPhone()) void PhoneRow.preload()

import { Box, MapPin, UserRound } from 'lucide-react'
import type { Look, Role } from '@/api/creative-script'
import { Poster, useVisible } from './media'
import { useSession } from './session'
export const icons = { character: UserRound, place: MapPin, prop: Box }
export function LookImage({ role, look }: { role: Role; look: Look }) {
  const space = useSession()
  const asset = space.library.get(look.asset_id ?? '')
  const Icon = icons[role.kind]
  const { ref, visible } = useVisible<HTMLSpanElement>()
  return (
    <span className="cs-look-image" ref={ref}>
      {asset ? (
        visible && <Poster space={space} asset={asset} />
      ) : (
        <Icon aria-hidden />
      )}
    </span>
  )
}

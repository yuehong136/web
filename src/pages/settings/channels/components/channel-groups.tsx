import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  supportsQrPairing,
  type ChatChannel,
  type RenderableProviderManifest,
} from '@/api/channel'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { countFaulted } from '../utils'
import { ChannelRow } from './channel-row'
import { ProviderLogo } from './provider-logo'

interface ChannelGroupsProps {
  channels: ChatChannel[]
  providers: RenderableProviderManifest[]
  busy: boolean
  onEdit: (channel: ChatChannel) => void
  onToggle: (channel: ChatChannel, enabled: boolean) => void
  onDelete: (channel: ChatChannel) => void
  onAdd: (provider: string) => void
}

/**
 * Connected channels, grouped by the platform they belong to.
 *
 * Grouping is what makes ten Feishu bots legible, and it is also where the
 * provider logo finally means something. It used to sit on every card as a
 * generic robot glyph — the wrong artwork in the wrong place, repeated once
 * per channel. Here it appears once, on the thing it identifies.
 *
 * Groups come from the channels themselves rather than from the provider
 * manifest, so a channel whose provider was later unregistered still shows up
 * under its own heading instead of vanishing from a page whose entire job is
 * to let you disable and delete it.
 */
export const ChannelGroups = ({
  channels,
  providers,
  busy,
  onEdit,
  onToggle,
  onDelete,
  onAdd,
}: ChannelGroupsProps) => {
  const { t } = useTranslation()

  const groups = new Map<string, ChatChannel[]>()
  for (const channel of channels) {
    const existing = groups.get(channel.channel)
    if (existing) existing.push(channel)
    else groups.set(channel.channel, [channel])
  }

  return (
    <div className="space-y-space-base">
      {[...groups.entries()].map(([provider, rows]) => {
        const manifest = providers.find((item) => item.provider === provider)
        const faulted = countFaulted(rows)

        return (
          <Card key={provider} padding="none">
            {/* Sticky so the platform stays named while you scroll ten rows
                of it. Deliberately no `overflow-hidden` on the Card: a
                clipping ancestor silently disables position:sticky, and the
                header carries its own top rounding instead. */}
            <div className="sticky top-0 z-10 flex items-center gap-space-sm rounded-t-lg border-b border-line-subtle bg-sunken px-space-base py-space-sm">
              <ProviderLogo
                provider={provider}
                displayName={provider}
                className="size-icon-md shrink-0"
              />
              <span className="font-medium text-fg">
                {t(`channel.providers.${provider}.name`, {
                  defaultValue: provider,
                })}
              </span>
              <span className="text-sm text-fg-subtle">{rows.length}</span>
              {/* Surfaced on the header so a fault is visible without reading
                  every row — the reason to look at this page at all. */}
              {faulted > 0 ? (
                <span className="rounded-radius-sm bg-danger-soft px-1.5 py-0.5 text-xs text-danger-fg">
                  {t('channel.health.faultedCount', { count: faulted })}
                </span>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                disabled={busy || !manifest}
                onClick={() => onAdd(provider)}
              >
                <Plus className="size-icon-sm" aria-hidden="true" />
                {t('channel.gallery.connect')}
              </Button>
            </div>

            <ul>
              {rows.map((channel) => (
                <ChannelRow
                  key={channel.id}
                  channel={channel}
                  canEdit={Boolean(manifest)}
                  qrPairing={supportsQrPairing(manifest)}
                  busy={busy}
                  onEdit={onEdit}
                  onToggle={onToggle}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}

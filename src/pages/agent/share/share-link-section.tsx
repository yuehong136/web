import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Globe, KeyRound, TriangleAlert } from 'lucide-react'
import { LinkField } from '@/components/patterns/link-field'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { formatTimestampCompact } from '@/lib/utils'
import { API_KEYS_PATH } from '@/pages/settings/settings-routes'

export function ShareLinkSection({
  url,
  tokenName,
  published,
  onPublishedChange,
  released,
  lastPublishedAt,
  onOpenPublish,
}: {
  url: string
  /** The token whose removal ends the link. */
  tokenName?: string
  published: boolean
  onPublishedChange: (published: boolean) => void
  released: boolean
  lastPublishedAt?: number
  onOpenPublish?: () => void
}) {
  const { t } = useTranslation()
  const heading = useId()

  const settingsLink = (
    <a href={API_KEYS_PATH} target="_blank" rel="noopener noreferrer">
      {t('agent.shareEmbed.tokenPlace', {
        page: t('layout.pageTitles.apiKeys'),
      })}
    </a>
  )

  return (
    <section aria-labelledby={heading} className="share-section">
      <h3 id={heading}>{t('agent.shareEmbed.link')}</h3>
      <LinkField
        label={t('agent.shareEmbed.link')}
        value={url}
        copyLabel={t('agent.shareEmbed.copyLink')}
        focusOnMount
      />
      <ul className="share-facts">
        <li>
          <Globe aria-hidden />
          <span>{t('agent.shareEmbed.whoCanOpen')}</span>
        </li>
        <li>
          <KeyRound aria-hidden />
          <span>
            {t('agent.shareEmbed.withdraw', { token: tokenName || '—' })}{' '}
            {settingsLink}
          </span>
        </li>
      </ul>
      <VisitorVersion
        published={published}
        onChange={onPublishedChange}
        released={released}
        lastPublishedAt={lastPublishedAt}
        onOpenPublish={onOpenPublish}
      />
    </section>
  )
}

/** Which of the two a visitor meets, and what that means right now. */
function VisitorVersion({
  published,
  onChange,
  released,
  lastPublishedAt,
  onOpenPublish,
}: {
  published: boolean
  onChange: (published: boolean) => void
  released: boolean
  lastPublishedAt?: number
  onOpenPublish?: () => void
}) {
  const { t } = useTranslation()
  const label = useId()
  const never = !released && !lastPublishedAt
  const broken = published && never
  let note: string
  if (!published)
    note = t(
      never
        ? 'agent.shareEmbed.visitorsSeeDraftUnpublished'
        : 'agent.shareEmbed.visitorsSeeDraft',
    )
  else if (never) note = t('agent.shareEmbed.neverPublished')
  else if (released) note = t('agent.shareEmbed.visitorsSeeLatest')
  else
    note = t('agent.shareEmbed.visitorsSeeOlder', {
      time: lastPublishedAt ? formatTimestampCompact(lastPublishedAt) : '',
    })

  return (
    <div className="share-version" data-broken={broken || undefined}>
      <div className="share-option">
        <span id={label}>{t('agent.shareEmbed.visitorsSee')}</span>
        <SegmentedControl
          size="sm"
          aria-labelledby={label}
          value={published ? 'published' : 'draft'}
          onValueChange={(value) => onChange(value === 'published')}
          options={[
            {
              value: 'published',
              label: t('agent.shareEmbed.publishedVersion'),
            },
            { value: 'draft', label: t('agent.shareEmbed.draftVersion') },
          ]}
        />
      </div>
      <div className="share-version-note" role={broken ? 'alert' : undefined}>
        {broken && <TriangleAlert aria-hidden />}
        <p>{note}</p>
        {published && !released && onOpenPublish && (
          <Button size="sm" variant="outline" onClick={onOpenPublish}>
            {t('agent.shareEmbed.goPublish')}
          </Button>
        )}
      </div>
    </div>
  )
}

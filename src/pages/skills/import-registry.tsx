import { ArrowUpRight, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { RegistryEvidence } from '@/api/skill-registry'
import { useImports } from './import-model'

type Props = {
  repository: string
  evidence: RegistryEvidence
  archived?: boolean
}

export function RegistryReceipt({ repository, evidence: r, archived }: Props) {
  const tx = useImports()
  const { i18n } = useTranslation()
  const [owner, slug] = repository.split('/')
  const Icon = r.reason ? ShieldAlert : ShieldCheck
  const format = new Intl.DateTimeFormat(
    i18n.resolvedLanguage || i18n.language,
    { dateStyle: 'medium', timeStyle: 'short' },
  )
  const checks = [
    [
      tx('clawVerify'),
      r.verified ? tx('clawPass') : tx('clawFail'),
      !r.verified,
    ],
    [tx('clawScan'), tx(`scan_${r.clawscan}`), r.clawscan !== 'clean'],
    [
      tx('clawInspector'),
      tx(`scan_${r.skillspector}`),
      r.skillspector !== 'clean',
    ],
  ] as const
  return (
    <section className="si-proof" data-rejected={!!r.reason}>
      <div className="si-proof-top">
        <a
          href={'https://clawhub.ai/' + owner + '/skills/' + slug}
          target="_blank"
          rel="noopener noreferrer"
        >
          <bdi dir="ltr">@{repository}</bdi>
          <ArrowUpRight aria-hidden />
        </a>
        <span>
          {tx('release')} <code dir="ltr">{r.release}</code>
        </span>
      </div>
      <h3 role={r.reason ? 'alert' : undefined}>
        <Icon aria-hidden />
        {r.reason
          ? tx(`clawStop_${r.reason}`)
          : tx(archived ? 'clawAtImport' : 'clawMatched')}
      </h3>
      <dl className="si-proof-checks">
        {checks.map(([label, verdict, flag]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd data-flag={flag}>{verdict}</dd>
          </div>
        ))}
      </dl>
      <dl className="si-proof-source">
        <div>
          <dt>{tx('clawChecked')}</dt>
          <dd>
            {r.checked_at ? (
              <time dateTime={new Date(r.checked_at).toISOString()}>
                {format.format(r.checked_at)}
              </time>
            ) : (
              tx('unknown')
            )}
          </dd>
        </div>
        <div>
          <dt>{tx('clawLicense')}</dt>
          <dd>
            <bdi>{r.license ?? tx('unknown')}</bdi>
          </dd>
        </div>
      </dl>
      {!!r.warnings.length && (
        <p className="si-proof-warning">
          {tx('clawWarnings', {
            items: r.warnings.map((w) => tx(`clawWarn_${w}_label`)).join(' · '),
          })}
        </p>
      )}
      <details>
        <summary>{tx('clawEvidence')}</summary>
        <dl className="si-proof-data">
          <div>
            <dt>{tx('clawVersion')}</dt>
            <dd>{tx(`scan_${r.status}`)}</dd>
          </div>
          <div>
            <dt>{tx('clawPublished')}</dt>
            <dd>
              <time dateTime={new Date(r.published_at).toISOString()}>
                {format.format(r.published_at)}
              </time>
            </dd>
          </div>
          {(
            ['publisher_sha256', 'reported_sha256', 'archive_sha256'] as const
          ).map(
            (k) =>
              r[k] && (
                <div key={k}>
                  <dt>{tx(k)}</dt>
                  <dd>
                    <code>{r[k]}</code>
                  </dd>
                </div>
              ),
          )}
        </dl>
        <p>{tx('clawHashes')}</p>
      </details>
    </section>
  )
}

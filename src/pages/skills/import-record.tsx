import { SKILL_DIGEST } from '@/api/skill-identifiers'
import { exactBytes } from '@/components/skill-use/format'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowUpRight,
  BookOpen,
  Braces,
  FileCheck2,
  GitBranch,
  ShieldAlert,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  skillImports,
  type Inspection,
  type SkillReview,
} from '@/api/skill-import'
import { skillKeys } from '@/hooks/skill-query-keys'
import { useMethodOwner } from '@/components/skill-use/model'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/components/ui/dialog'
import { RegistryReceipt } from './import-registry'
import { SkillError } from './skill-shared'
import { useImports, type LabelKey } from './import-model'
import './skill-import.css'

function useFinding() {
  const tx = useImports()
  const { i18n } = useTranslation()
  return (code: string) =>
    i18n.exists('skills.imports.' + code)
      ? tx(code as LabelKey)
      : tx('unknown_declaration')
}

function Warnings({ data }: { data: Inspection }) {
  const tx = useImports()
  const label = useFinding()
  const local = data.findings.filter((f) => f.code !== 'registry_warning')
  if (!local.length) return null
  const warnings = new Map<string, Inspection['findings']>()
  for (const item of local) {
    const group = warnings.get(item.code)
    if (group) group.push(item)
    else warnings.set(item.code, [item])
  }
  return (
    <section className="si-warnings">
      <h3>
        <ShieldAlert aria-hidden />
        {tx('findings')}
        <span>{local.length}</span>
      </h3>
      {Array.from(warnings, ([code, items]) => (
        <details
          key={code}
          open={items.length === 1 || items[0].level === 'block'}
        >
          <summary>
            {label(code)} · {items.length}
          </summary>
          {items.map((f) => (
            <code key={f.file}>{f.file}</code>
          ))}
        </details>
      ))}
    </section>
  )
}
function Changes({ changes: d }: { changes: SkillReview['difference'] }) {
  const tx = useImports()
  const label = useFinding()
  if (!d.previous) return null
  const groups = (['added', 'changed', 'removed'] as const).filter(
    (k) => d[k].length > 0,
  )
  return (
    <section className="si-changes">
      <h3>
        <GitBranch aria-hidden />
        {tx(d.previous.active === false ? 'compareInstalled' : 'compare', {
          version: d.previous.version,
        })}
      </h3>
      {d.source_changed && <p>{tx('newOrigin')}</p>}
      {!groups.length && <p>{tx('sameFiles')}</p>}
      {groups.map((k) => (
        <details key={k}>
          <summary>
            {tx(k)} · {d[k].length}
          </summary>
          {d[k].map((p) => (
            <code key={p}>{p}</code>
          ))}
        </details>
      ))}
      {!d.previous.reviewed ? (
        <p>{tx('noBase')}</p>
      ) : (
        <>
          {d.new_findings.length > 0 && (
            <p>
              {tx('newFindings')}{' '}
              <bdi>{d.new_findings.map(label).join(' · ')}</bdi>
            </p>
          )}
          {d.new_requirements.length > 0 && (
            <div>
              {tx('newReq')} <bdi>{d.new_requirements.join(', ')}</bdi>
            </div>
          )}
          {d.removed_requirements.length > 0 && (
            <div>
              {tx('oldReq')} <bdi>{d.removed_requirements.join(', ')}</bdi>
            </div>
          )}
        </>
      )}
    </section>
  )
}

type ReviewMeta = {
  data: Inspection
  links: SkillReview['related']
  archived?: boolean
  description?: string
}
function Evidence({ data, links, archived, description }: ReviewMeta) {
  const tx = useImports()
  const repo = data.repository
  const github =
    repo &&
    data.revision &&
    'https://github.com/' +
      repo +
      '/tree/' +
      data.revision +
      (data.root === '.'
        ? ''
        : '/' + data.root.split('/').map(encodeURIComponent).join('/'))
  return (
    <>
      <div className="si-chips">
        <span data-verdict={data.decision}>{tx(data.decision)}</span>
        {data.decision !== 'blocked' && (
          <>
            {data.decision !== 'text' && (
              <span>{tx(data.guidance ? 'guideReady' : 'fileOnly')}</span>
            )}
            {data.guidance && !data.suggestible && <span>{tx('manual')}</span>}
          </>
        )}
      </div>
      {data.registry && data.repository && (
        <RegistryReceipt
          repository={data.repository}
          evidence={data.registry}
          archived={archived}
        />
      )}
      {description &&
        (description.length > 160 ? (
          <details>
            <summary>{tx('purpose')}</summary>
            <p className="si-summary" dir="auto">
              {description}
            </p>
          </details>
        ) : (
          <p className="si-summary" dir="auto">
            {description}
          </p>
        ))}
      <dl className="si-meta">
        <div>
          <dt>{tx('source')}</dt>
          <dd>
            {github ? (
              <a href={github} target="_blank" rel="noopener noreferrer">
                {data.provider === 'skills.sh' ? 'skills.sh · ' : ''}
                {repo} <ArrowUpRight aria-hidden />
              </a>
            ) : data.provider === 'skills.sh' ? (
              'skills.sh'
            ) : (
              tx(data.provider)
            )}
          </dd>
        </div>
        {data.root !== '.' && (
          <div>
            <dt>{tx('folder')}</dt>
            <dd>
              <bdi>{data.root}</bdi>
            </dd>
          </div>
        )}
        {data.revision && (
          <div className="si-revision">
            <dt>{tx('commit')}</dt>
            <dd>
              <code>{data.revision}</code>
            </dd>
          </div>
        )}
        {(['author', 'declared_version', 'license'] as const).map((key) => (
          <div key={key}>
            <dt>
              {tx(
                key === 'author'
                  ? 'own'
                  : key === 'license'
                    ? 'license'
                    : data.registry
                      ? 'clawDeclared'
                      : 'upstream',
              )}
            </dt>
            <dd>
              <bdi>
                {data[key] ||
                  (key === 'license' && data.license_file) ||
                  tx('unknown')}
              </bdi>
            </dd>
          </div>
        ))}
      </dl>
      <Warnings data={data} />
      {data.dependencies.length > 0 && (
        <details open={data.dependencies.length <= 5}>
          <summary>
            {tx('packages')} · {data.dependencies.length}
          </summary>
          {data.dependencies.map((d, i) => (
            <div key={i} className="si-file">
              <span>
                <bdi>
                  {d.kind} · {d.name}
                  {d.version ? ' ' + d.version : ''}
                </bdi>
                <code>{d.file}</code>
              </span>
              <small>{tx(d.evidence)}</small>
            </div>
          ))}
        </details>
      )}
      {!!links.length && (
        <section>
          <h3>{tx('related')}</h3>
          {links.map((e, i) => (
            <div className="si-file" key={i}>
              <bdi>
                {e.parent} → {e.name}
                {e.version ? '@' + e.version : ''}
              </bdi>
              <small>
                {tx(e.status)} {e.active}
              </small>
            </div>
          ))}
          <p>{tx('noteLinks')}</p>
        </section>
      )}
      <p className="si-note">{tx('restricted')}</p>
    </>
  )
}

export function ImportDetails({ data: d }: { data: SkillReview }) {
  const tx = useImports()
  return (
    <div className="si-report">
      <div className="si-names">
        <h3>
          <FileCheck2 aria-hidden />
          <bdi>{d.name}</bdi>
        </h3>
        <span>
          {d.inspection.registry && tx('version') + ' '}
          {d.version} · {tx('fileCount', { n: d.files.length })} ·{' '}
          <code title={d.digest}>#{d.digest.slice(0, 10)}</code>
        </span>
      </div>
      <Changes changes={d.difference} />
      <Evidence
        data={d.inspection}
        links={d.related}
        description={d.description}
      />
      <details>
        <summary>
          {tx('files')} · {d.files.length}
        </summary>
        {d.files.map((f) => (
          <div className="si-file" key={f.path}>
            <bdi>{f.path}</bdi>
            <small title={f.sha256}>{exactBytes(f.size)}</small>
          </div>
        ))}
      </details>
      <details>
        <summary>{tx('contents')}</summary>
        <pre dir="auto">{d.excerpt}</pre>
        {d.truncated && <small>{tx('excerpt')}</small>}
      </details>
    </div>
  )
}

type Installed = {
  space: string
  version: string
  digest: string
  name: string
}
function RecordPane({ space, version, digest }: Installed) {
  const tx = useImports()
  const owner = useMethodOwner()
  const q = useQuery({
    enabled: !!owner,
    queryKey: [...skillKeys.space(space), 'inspection', owner, version, digest],
    queryFn: ({ signal }) =>
      skillImports.record(space, version, digest, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
  })
  if (q.error)
    return (
      <div className="si-report">
        <SkillError error={q.error} />
        <Button variant="outline" onClick={() => void q.refetch()}>
          {tx('recheck')}
        </Button>
      </div>
    )
  if (!q.data) return <output className="si-report">{tx('looking')}</output>
  return (
    <div className="si-report">
      {q.data.inspection ? (
        <Evidence data={q.data.inspection} links={q.data.related} archived />
      ) : (
        <p>{tx('noRecord')}</p>
      )}
      <dl>
        <dt>{SKILL_DIGEST}</dt>
        <dd>
          <code>{digest}</code>
        </dd>
      </dl>
    </div>
  )
}
export function ImportRecord(props: Installed) {
  const [open, setOpen] = useState(false)
  const tx = useImports()
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <Braces aria-hidden />
        {tx('record')}
      </Button>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent size="lg" modal className="si-modal">
            <DialogHeader>
              <DialogTitle>
                <span className="si-name">
                  <BookOpen aria-hidden />
                  <bdi>{props.name}</bdi>
                </span>
              </DialogTitle>
              <DialogDescription>{tx('recordSub')}</DialogDescription>
            </DialogHeader>
            <div className="si-scroll">
              <RecordPane {...props} />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

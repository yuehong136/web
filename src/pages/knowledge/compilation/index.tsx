import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { KnowledgeSectionTemplate } from '@/pages/knowledge/components/knowledge-section-template'
import { LinkedMethod } from './method-author'
import { BuildMenu } from './wiki/build-status'
import { NavigationView } from './wiki/navigation-view'
import { SkillsView, useSkills } from './wiki/skills-view'
import { useBuild } from './wiki/use-build'
import { useReadingAddress } from './wiki/use-reading-address'
import { useArticles, WikiView } from './wiki/wiki-view'

const DatasetStructure = lazyPanel<{ id: string }>(
  () =>
    import('./dataset-structure').then(({ DatasetStructure }) => ({
      default: DatasetStructure,
    })),
  undefined,
  'p-space-lg',
)

const Setup = lazyPanel<{ id: string }>(
  () => import('./setup').then(({ Setup }) => ({ default: Setup })),
  undefined,
  'p-space-lg',
)

export function KnowledgeCompilationPage() {
  const { id = '' } = useParams()
  return <Compilation key={id} id={id} />
}

/** What was written from the documents, to be read. How it is made comes second. */
function Compilation({ id }: { id: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const address = useReadingAddress()
  const { view } = address
  const kind = view === 'skills' ? 'skill' : 'artifact'
  const articles = useArticles(id)
  const skills = useSkills(id, kind === 'skill')
  const build = useBuild(
    id,
    kind,
    kind === 'skill'
      ? skills.isSuccess && !skills.data?.skill_with_weight.length
      : articles.data?.length === 0,
  )
  // Once opened it stays, and with it a template that is still being written.
  const [setupOpened, openSetup] = useState(view === 'setup')
  if (view === 'setup' && !setupOpened) openSetup(true)
  useEffect(() => {
    const later = window.setTimeout(Setup.preload, 1500)
    return () => window.clearTimeout(later)
  }, [])

  return (
    <KnowledgeSectionTemplate
      title={t('knowledge.nav.compilation')}
      bodyScroll="none"
      toolbar={
        <div className="flex min-w-0 items-center gap-space-sm">
          <div className="scrollbar-none min-w-0 overflow-x-auto">
            <SegmentedControl
              size="sm"
              aria-label={t('knowledge.compilation.views')}
              value={view === 'graph' ? 'wiki' : view}
              onValueChange={(next) =>
                void navigate(address.to({ view: next }))
              }
              options={[
                { value: 'wiki', label: t('knowledge.compilation.artifact') },
                { value: 'skills', label: t('knowledge.compilation.skill') },
                {
                  value: 'navigation',
                  label: t('knowledge.compilation.navigationTab'),
                },
                {
                  value: 'structure',
                  label: t('knowledge.compilation.structureTab'),
                },
                { value: 'setup', label: t('knowledge.compilation.setup') },
              ]}
            />
          </div>
          <span className="flex-1" />
          {view !== 'setup' &&
            view !== 'navigation' &&
            view !== 'structure' && (
              <BuildMenu
                key={kind}
                id={id}
                build={build}
                canClear={
                  kind === 'skill'
                    ? skills.data?.can_delete === true
                    : !!build.trace.data?.id
                }
              />
            )}
        </div>
      }
    >
      <LinkedMethod dataset={id} />
      {(view === 'wiki' || view === 'graph') && (
        <WikiView id={id} articles={articles} build={build} address={address} />
      )}
      {view === 'structure' && <DatasetStructure id={id} />}
      {view === 'navigation' && <NavigationView id={id} />}
      {view === 'skills' && (
        <SkillsView id={id} skills={skills} build={build} address={address} />
      )}
      {setupOpened && (
        <div
          hidden={view !== 'setup'}
          data-scroll-root="compilation-setup"
          className="scroll-area min-h-0 flex-1 overflow-y-auto"
        >
          <Setup id={id} />
        </div>
      )}
    </KnowledgeSectionTemplate>
  )
}

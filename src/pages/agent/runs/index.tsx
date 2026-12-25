import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, History, X } from 'lucide-react'
import { WorkspacePageTemplate } from '@/components/page-templates'
import { PageToolbar } from '@/components/patterns'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useFetchAgent } from '@/hooks/use-agent-request'
import { useRunList } from '@/hooks/use-run-target'
import { resolveLocalizedText } from '@/lib/agent'
import { RunDetail } from './components/run-detail'
import { RunList } from './components/run-list'
import { RunStarter } from './components/run-starter'
import { runPath } from './run-path'

/**
 * Runs of one published agent that go on without this page. The address
 * names the run, so a reload or another device finds the same one.
 */
export function AgentRunsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { id: agentId = '', runId } = useParams()
  const [listOpen, setListOpen] = useState(false)
  const agent = useFetchAgent(agentId)
  const list = useRunList(agentId)
  const name = resolveLocalizedText(agent.data?.title, t('agent.unnamedAgent'))
  const entry = list.data?.pages
    .flatMap((page) => page.runs)
    .find((run) => run.id === runId)

  return (
    <WorkspacePageTemplate
      className="h-full overflow-hidden bg-surface"
      header={
        <PageToolbar
          className="min-h-16 border-line-subtle bg-surface px-space-base md:px-space-md"
          left={
            <div className="flex min-w-0 items-center gap-space-sm">
              <Sheet open={listOpen} onOpenChange={setListOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="md:hidden"
                    aria-label={t('runs.list.show')}
                  >
                    <History className="size-icon-md" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  showCloseButton={false}
                  className="flex w-full max-w-sm flex-col gap-space-sm bg-canvas p-space-base motion-reduce:animate-none motion-reduce:transition-none"
                >
                  <SheetHeader className="flex-row items-center justify-between space-y-0 text-left">
                    <SheetTitle>{t('runs.list.title')}</SheetTitle>
                    <SheetClose asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('common.close')}
                      >
                        <X className="size-icon-sm" />
                      </Button>
                    </SheetClose>
                  </SheetHeader>
                  <SheetDescription className="sr-only">
                    {t('runs.description')}
                  </SheetDescription>
                  <div className="min-h-0 flex-1">
                    <RunList
                      agentId={agentId}
                      runId={runId}
                      query={list}
                      onNavigate={() => setListOpen(false)}
                    />
                  </div>
                </SheetContent>
              </Sheet>
              <EntityAvatar
                name={name}
                src={agent.data?.avatar}
                seed={agentId}
                badge="agent"
              />
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-fg">
                  {name}
                </h1>
                <p className="text-xs text-fg-muted">{t('runs.title')}</p>
              </div>
            </div>
          }
          right={
            <Button asChild variant="ghost" size="sm">
              <Link
                to={`/agent/${encodeURIComponent(agentId)}/explore`}
                aria-label={t('runs.backToExplore')}
              >
                <ArrowLeft className="size-icon-sm" />
                <span className="hidden sm:inline">
                  {t('runs.backToExplore')}
                </span>
              </Link>
            </Button>
          }
        />
      }
    >
      <div className="flex h-full min-h-0 overflow-hidden">
        <aside className="hidden w-64 shrink-0 border-r border-line-subtle bg-canvas md:block">
          <RunList agentId={agentId} runId={runId} query={list} />
        </aside>
        <main className="scroll-area flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
          {runId ? (
            <RunDetail
              key={runId}
              agentId={agentId}
              runId={runId}
              excerpt={entry?.excerpt}
            />
          ) : (
            <RunStarter
              key={agentId}
              agentId={agentId}
              agentName={name}
              onStarted={({ runId: started }) =>
                void navigate(runPath(agentId, started))
              }
            />
          )}
        </main>
      </div>
    </WorkspacePageTemplate>
  )
}

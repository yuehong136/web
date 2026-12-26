import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MessageSquareMore, NotebookText, Play } from 'lucide-react'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { lazyPanel } from '@/components/ui/lazy-panel'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EMPTY_RUNTIME_CHAT_DRAFT } from '../../components/runtime-chat/types'
import { AgentChatBox } from './components/agent-chat-box'
import { AgentRunPanel } from './components/agent-run-panel'
import { RuntimeHeader } from './components/runtime-header'
import { RuntimeProgress } from './components/runtime-progress'
import { RuntimeWorkbenchView, type RuntimeWorkbenchProps } from './types'

export type { AgentRuntimeController, RuntimeWorkbenchSummary } from './types'
export { AgentRuntimeStatus, RuntimeWorkbenchView } from './types'

// Both live and historical logs use the same diagnostic workbench. Load it
// on intent, keeping the editor, running controller and composer mounted.
const loadLogs = () => import('./components/runtime-log-panel')
const preloadLogs = () => void loadLogs().catch(() => undefined)
const RuntimeLogPanel = lazyPanel(async () => ({
  default: (await loadLogs()).RuntimeLogPanel,
}))

export function RuntimeWorkbench(props: RuntimeWorkbenchProps) {
  const { controller } = props
  // Keep unsent input outside the Sheet and tabs. Only a deliberate session
  // change or opening another canvas starts a new draft.
  return (
    <RuntimeWorkspace
      key={`${controller.canvasId}:${controller.draftRevision}`}
      {...props}
    />
  )
}

function RuntimeWorkspace({
  open,
  view,
  controller,
  width,
  onOpenChange,
  onViewChange,
}: RuntimeWorkbenchProps) {
  const { t } = useTranslation()
  const composerRef = useRef<ChatComposerRef>(null)
  const [draft, setDraft] = useState(EMPTY_RUNTIME_CHAT_DRAFT)
  const historyId =
    view === RuntimeWorkbenchView.LOG ? controller.viewingSessionId : undefined
  const canReview =
    controller.hasLogs ||
    controller.hasMessages ||
    controller.sessionId ||
    historyId
  const navigate = (target: RuntimeWorkbenchView) => {
    if (controller.viewingSessionId)
      controller.handleSwitchViewingSession(undefined)
    onViewChange(target)
  }
  const recoverable = controller.recoverableDraft
  const editMessage =
    recoverable && !draft.content && !draft.files.length
      ? () => {
          setDraft(recoverable)
          composerRef.current?.focus()
        }
      : undefined

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      disablePointerDismissal
    >
      <SheetContent
        showOverlay={false}
        showCloseButton={false}
        initialFocus={() =>
          view === RuntimeWorkbenchView.CONVERSATION
            ? (composerRef.current?.inputElement ?? true)
            : true
        }
        className="top-0 flex h-auto w-full max-w-full flex-col gap-0 overflow-hidden p-0 transition-[width] sm:w-md sm:max-w-full"
        style={width ? { width } : undefined}
      >
        <SheetTitle className="sr-only">
          {t('agent.runtimePanel.workbench.title')}
        </SheetTitle>
        <SheetDescription className="sr-only">
          {t('agent.runtimePanel.workbench.description')}
        </SheetDescription>
        <RuntimeHeader
          controller={controller}
          historyId={historyId}
          onClose={() => onOpenChange(false)}
          onReset={() => {
            controller.handleReset()
            navigate(
              controller.isTaskMode
                ? RuntimeWorkbenchView.RUN
                : RuntimeWorkbenchView.CONVERSATION,
            )
          }}
          onViewChange={onViewChange}
        />
        <Tabs
          value={view}
          onValueChange={(nextView) =>
            navigate(nextView as RuntimeWorkbenchView)
          }
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 border-b border-line px-space-md">
            <TabsList
              className="w-full justify-start gap-space-sm border-0 sm:gap-space-md"
              aria-label={t('agent.runtimePanel.workbench.title')}
            >
              <TabsTrigger value={RuntimeWorkbenchView.RUN}>
                <Play aria-hidden />
                {t('agent.runtimePanel.workbench.runTab')}
              </TabsTrigger>
              <TabsTrigger value={RuntimeWorkbenchView.CONVERSATION}>
                <MessageSquareMore aria-hidden />
                {t('agent.runtimePanel.workbench.conversationTab')}
              </TabsTrigger>
              <TabsTrigger
                value={RuntimeWorkbenchView.LOG}
                disabled={!canReview}
                onFocus={preloadLogs}
                onPointerEnter={preloadLogs}
              >
                <NotebookText aria-hidden />
                {t('agent.runtime.logs')}
              </TabsTrigger>
            </TabsList>
          </div>
          <RuntimeProgress
            controller={controller}
            view={view}
            onNavigate={navigate}
            onEditMessage={editMessage}
          />

          <TabsContent
            value={RuntimeWorkbenchView.RUN}
            forceMount
            className="mt-0 min-h-0 flex-1 overflow-auto"
          >
            <AgentRunPanel
              controller={controller}
              onOpenConversation={() =>
                navigate(RuntimeWorkbenchView.CONVERSATION)
              }
            />
          </TabsContent>

          <TabsContent
            value={RuntimeWorkbenchView.CONVERSATION}
            forceMount
            className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <AgentChatBox
              controller={controller}
              composer={{ draft, onDraftChange: setDraft, composerRef }}
            />
          </TabsContent>

          <TabsContent
            value={RuntimeWorkbenchView.LOG}
            className="mt-0 min-h-0 flex-1 overflow-auto"
          >
            <RuntimeLogPanel controller={controller} historyId={historyId} />
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  )
}

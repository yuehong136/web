import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { compilationAPI } from '@/api/knowledge-compilation'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/constants'
import {
  compilationKeys,
  useTemplateGroups,
} from '@/hooks/use-knowledge-compilation'
import { Feedback } from '@/pages/knowledge/compilation/common'
import { GroupForm } from '@/pages/knowledge/compilation/group-form'
import { useAuthStore } from '@/stores/auth'

function Editor({ actor, groupId }: { actor: string; groupId?: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { search, state } = useLocation()
  const editor = useTemplateGroups(true, false)
  const detail = useQuery({
    queryKey: [...compilationKeys.groups(), actor, groupId],
    enabled: !!groupId,
    queryFn: ({ signal }) => compilationAPI.group(groupId!, signal),
    retry: false,
    gcTime: 0,
  })
  const back = () =>
    navigate({ pathname: ROUTES.AGENTS, search }, { replace: true })
  return (
    <main className="scroll-area min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-3xl gap-space-md p-space-base md:p-space-lg">
        <div className="flex min-w-0 items-center gap-space-sm">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('common.back')}
            disabled={editor.save.isPending}
            onClick={back}
          >
            <ArrowLeft aria-hidden="true" />
          </Button>
          <h1 className="min-w-0 text-lg font-semibold break-words">
            {groupId
              ? detail.data?.name || t('knowledge.compilation.group')
              : t('knowledge.compilation.newGroup')}
          </h1>
        </div>
        {groupId && detail.isPending ? (
          <output>{t('knowledge.common.loading')}</output>
        ) : groupId && detail.isError ? (
          <Feedback error={detail.error} retry={() => void detail.refetch()} />
        ) : (
          <GroupForm
            group={detail.data}
            initialName={
              !groupId &&
              state?.actor === actor &&
              typeof state?.name === 'string'
                ? state.name
                : ''
            }
            editor={editor}
            done={back}
          />
        )}
      </div>
    </main>
  )
}

export default function CompilationEditor() {
  const { groupId } = useParams()
  const actor = useAuthStore((s) => s.user?.id)
  return actor ? (
    <Editor
      key={JSON.stringify([actor, groupId])}
      actor={actor}
      groupId={groupId}
    />
  ) : null
}

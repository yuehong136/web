import { RefreshCw } from 'lucide-react'
import type { MethodUse } from '@/api/skill-use-contract'
import { MethodSet } from '@/components/skill-use/method-readable'
import { useDisclosure } from '@/components/skill-use/model'
import { Button } from '@/components/ui/button'
import { message, Problem, useText } from '@/pages/creative/common'

// The exact text a model will be given, read again before every paid call.
export function useSkillConsent(uses: MethodUse[]) {
  const shown = useDisclosure('studio', uses)
  return { uses, shown, ready: !!shown.data && !shown.isFetching }
}

export function SkillConsent({
  of: { uses, shown },
}: {
  of: ReturnType<typeof useSkillConsent>
}) {
  const tx = useText()
  if (shown.data)
    return <MethodSet uses={uses} values={shown.data.map((c) => c.context)} />
  if (!shown.error || shown.isFetching)
    return <output>{tx('pgReadSkills')}</output>
  return (
    <>
      {message(shown.error) === 'timeout' ? (
        <p role="alert">{tx('pgSkillWait')}</p>
      ) : (
        <Problem reason={shown.error} />
      )}
      <p>{tx('pgNoCall')}</p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => void shown.refetch({ cancelRefetch: false })}
      >
        <RefreshCw />
        {tx('pgReadAgain')}
      </Button>
    </>
  )
}

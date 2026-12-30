import { afterEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { Operator } from '../../constant'
import { mergeOperatorFormWithDefaults } from '../../operators/defaults'
import { useInitializeOperatorParams } from '../use-add-node'

vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: {} }),
}))
vi.mock('@/hooks/use-model-provider-request', () => ({
  useDefaultModelReference: () => ({ reference: 'personal-chat' }),
}))
vi.mock('@/hooks/model-owner', () => ({ useSharedModelOwner: () => undefined }))

const harness = createReactHarness()
afterEach(harness.cleanup)
it('lets templates pick their model until a compiler explicitly overrides it', async () => {
  const seen = vi.fn()
  function Capture() {
    const { initializeOperatorParams } = useInitializeOperatorParams()
    seen(
      initializeOperatorParams(Operator.Compiler),
      initializeOperatorParams(Operator.Extractor),
    )
    return null
  }
  await harness.render(<Capture />)
  expect(seen).toHaveBeenCalledWith(
    expect.objectContaining({ llm_id: '' }),
    expect.objectContaining({ llm_id: 'personal-chat' }),
  )
  expect(seen.mock.calls[0]?.[0]).not.toHaveProperty(
    'compilation_template_group_ids',
  )
  expect(
    mergeOperatorFormWithDefaults(Operator.Compiler, {
      llm_id: 'existing',
      compilation_template_group_id: 'group',
    }),
  ).toMatchObject({
    llm_id: 'existing',
    compilation_template_group_id: 'group',
  })
})

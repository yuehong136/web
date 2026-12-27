import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ExtractorForm } from '@/pages/agent/form/extractor'
import { ParserForm } from '@/pages/agent/form/parser'
import { TitleChunkerForm } from '@/pages/agent/form/title-chunker'
import { TokenChunkerForm } from '@/pages/agent/form/token-chunker'
import { TokenizerForm } from '@/pages/agent/form/tokenizer'
import {
  FormBindingContext,
  type OperatorDraft,
} from '@/pages/agent/hooks/form-binding-context'
import {
  normalizeOperatorFormForDsl,
  normalizeOperatorFormForStore,
} from '@/pages/agent/operators/normalizers'
import {
  nodeDraft,
  pipelineOperators,
  type NodeValues,
  type PipelineNode,
} from './pipeline-parameters'

const forms = {
  Parser: ParserForm,
  TokenChunker: TokenChunkerForm,
  TitleChunker: TitleChunkerForm,
  Extractor: ExtractorForm,
  Tokenizer: TokenizerForm,
}

interface Props {
  node: PipelineNode
  patch?: NodeValues
  label: string
  close: () => void
  apply: (initial: NodeValues, values: NodeValues) => void
}

/** Hold edits locally until confirmation. The enclosing dataset form owns the PUT. */
export default function PipelineOperatorDialog({
  node,
  patch,
  label,
  close,
  apply,
}: Props) {
  const { t } = useTranslation()
  const draft = useRef<OperatorDraft | null>(null)
  const [checking, setChecking] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const operator = pipelineOperators[node.name]
  const OperatorForm = forms[operator]
  const [initialValues] = useState(() =>
    normalizeOperatorFormForStore(operator, nodeDraft(node.params, patch)),
  )
  const binding = useMemo(
    () => ({
      nodeId: node.id,
      formData: initialValues,
      registerDraft(value: OperatorDraft | null) {
        draft.current = value
      },
    }),
    [initialValues, node.id],
  )

  async function confirm() {
    const form = draft.current
    if (!form || checking) return
    setChecking(true)
    try {
      const valid = await form.validate()
      if (form !== draft.current) return
      setInvalid(!valid)
      if (!valid) return
      apply(
        normalizeOperatorFormForDsl(operator, form.initial),
        normalizeOperatorFormForDsl(operator, form.read()),
      )
      close()
    } finally {
      setChecking(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent placement="side" size="xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription className="break-all">{node.id}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div onSubmit={(event) => event.stopPropagation()}>
            <FormBindingContext.Provider value={binding}>
              <OperatorForm />
            </FormBindingContext.Provider>
          </div>
        </DialogBody>
        <DialogFooter>
          {invalid && (
            <p role="alert" className="text-sm text-danger-fg">
              {t('common.saveFailed')}
            </p>
          )}
          <Button type="button" variant="outline" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            disabled={checking}
            onClick={() => void confirm()}
          >
            {t('common.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

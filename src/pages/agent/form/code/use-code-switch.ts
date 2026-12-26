import { useState } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import { restoreNodeForm, useHistoryState } from '../../history/graph-history'
import useGraphStore from '../../store'
import {
  deserializeCodeOutputContract,
  serializeCodeOutputContract,
  type CodeOutputMap,
} from '../../utils/code-outputs'
import {
  CodeTemplateId,
  CodeTemplatePresetMap,
  findCodeTemplate,
} from '../../utils/code-templates'
import { getCodeLanguageLabel } from './code-editor-config'
import { getCodeTemplateLabel } from './code-template-selector'
import { keepScriptDraft, readScriptDraft } from './script-drafts'
import type { CodeTemplateIdValue, ProgrammingLanguageValue } from './types'

/** Long enough to read what happened and decide. */
const UNDO_OFFER_MS = 10_000

const written = (lang: string, script: string) =>
  !!script.trim() && !findCodeTemplate(lang, script)

/** Only the newest replacement can be taken back from its notice. */
let withdrawOffer = () => {}

function offerUndo(
  nodeId: string,
  values: Record<string, unknown>,
  title: string,
  { description, label }: { description?: string; label: string },
) {
  const id = toast(title, {
    description,
    duration: UNDO_OFFER_MS,
    action: { label, onClick: () => restoreNodeForm(nodeId, values) },
  })
  // Nothing is left to take back here once the canvas undid the change, or
  // the node or its canvas is gone.
  const stopHistory = useHistoryState.subscribe(({ restored }, before) => {
    if (restored[nodeId] !== before.restored[nodeId]) withdrawOffer()
  })
  const stopGraph = useGraphStore.subscribe(({ getNode }) => {
    if (!getNode(nodeId)) withdrawOffer()
  })
  withdrawOffer = () => {
    stopHistory()
    stopGraph()
    toast.dismiss(id)
    withdrawOffer = () => {}
  }
}

/**
 * Changing the language or applying a template replaces the script. Both keep
 * what was written: the other language's code comes back when its language
 * does, and replaced code can be put back from the notice.
 */
export function useCodeSwitch<Values extends FieldValues>(
  nodeId: string | undefined,
  form: UseFormReturn<Values>,
) {
  const { t } = useTranslation()
  const read = () => {
    const { lang, script, outputs } = form.getValues()
    return {
      lang: lang as ProgrammingLanguageValue,
      script: (script ?? '') as string,
      outputs: outputs as CodeOutputMap | undefined,
      contract: deserializeCodeOutputContract({ outputs }).contract,
    }
  }
  const [templateId, setTemplateId] = useState<CodeTemplateIdValue>(() => {
    const { lang, script, contract } = read()
    return (
      findCodeTemplate(lang, script) ??
      (contract.type === CodeTemplatePresetMap.object_result.outputType
        ? CodeTemplateId.ObjectResult
        : CodeTemplateId.StringResult)
    )
  })

  const replace = (
    next: { lang: ProgrammingLanguageValue; script: string; type?: string },
    notice: false | { title: string; description?: string },
  ) => {
    const { lang, script, outputs, contract } = read()
    const values = {
      lang: next.lang,
      script: next.script,
      outputs:
        next.type === undefined
          ? outputs
          : serializeCodeOutputContract({ ...contract, type: next.type }),
    }
    for (const [name, value] of Object.entries(values))
      form.setValue(name as never, value as never, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      })

    withdrawOffer()
    if (notice && nodeId)
      offerUndo(nodeId, { lang, script, outputs }, notice.title, {
        description: notice.description,
        label: t('agent.canvas.controls.undo'),
      })
  }

  /** Puts the code of the language being left aside, if there is any. */
  const leaveLanguage = () => {
    const { lang, script, contract } = read()
    const own = written(lang, script)
    keepScriptDraft(
      nodeId,
      lang,
      own ? { script, type: contract.type } : undefined,
    )
    return own
  }

  const switchLanguage = (nextLang: ProgrammingLanguageValue) => {
    const { lang } = read()
    if (nextLang === lang) return
    const own = leaveLanguage()

    // The artifact template exists for Python only.
    const nextTemplate =
      templateId === CodeTemplateId.CsvArtifact
        ? CodeTemplateId.StringResult
        : templateId
    setTemplateId(nextTemplate)
    replace(
      {
        lang: nextLang,
        ...(readScriptDraft(nodeId, nextLang) ?? {
          script: CodeTemplatePresetMap[nextTemplate].scripts[nextLang],
        }),
      },
      own && {
        title: t('flow.codeLanguageSwitched', {
          language: getCodeLanguageLabel(nextLang),
        }),
        description: t('flow.codeLanguageKept', {
          language: getCodeLanguageLabel(lang),
        }),
      },
    )
  }

  const applyTemplate = (nextTemplate: CodeTemplateIdValue) => {
    const { lang, script } = read()
    const preset = CodeTemplatePresetMap[nextTemplate]
    const nextLang = preset.language ?? lang
    const replacesOwn =
      nextLang === lang
        ? written(lang, script)
        : leaveLanguage() || !!readScriptDraft(nodeId, nextLang)
    setTemplateId(nextTemplate)
    replace(
      {
        lang: nextLang,
        script: preset.scripts[nextLang],
        type: preset.outputType,
      },
      replacesOwn && {
        title: t('flow.codeTemplateApplied', {
          template: getCodeTemplateLabel(nextTemplate, t),
        }),
      },
    )
  }

  return { templateId, switchLanguage, applyTemplate }
}

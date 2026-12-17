import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GatewayCatalogModel } from '@/api/model-gateway'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  curlImageSample,
  imageCallName,
  nodeImageSample,
  pythonImageSample,
  sampleModels,
  type SampleAction,
} from '../../image-samples'
import { curlSample, nodeSample, pythonSample } from '../../samples'
import { PREFIX } from '../../utils'
import { CodeSamples } from '../code-samples'
import { ModelChoice } from '../model-choice'

const actions: SampleAction[] = ['chat', 'images', 'imageEdits']
const overview = `${PREFIX}.overview`

interface EndpointSamplesProps {
  baseUrl: string
  models: GatewayCatalogModel[]
}

export function EndpointSamples({ baseUrl, models }: EndpointSamplesProps) {
  const { t } = useTranslation()
  const [action, setAction] = useState<SampleAction>(
    () => actions.find((item) => sampleModels(models, item).length) ?? 'chat',
  )
  const [choice, setChoice] = useState('')
  const offered = sampleModels(models, action)
  const chat = action === 'chat'
  const nameOf = chat
    ? (item: GatewayCatalogModel) => item.call_name
    : imageCallName
  const selected = offered.find((item) => nameOf(item) === choice) ?? offered[0]
  const edit = action === 'imageEdits'
  const sample = {
    baseUrl: baseUrl.replace(/\/+$/, ''),
    apiKey: t(`${overview}.sampleKey`),
    model: selected ? nameOf(selected) : '',
    prompt: chat
      ? t(`${overview}.samplePrompt`)
      : edit
        ? t(`${overview}.editPrompt`)
        : t(`${overview}.generatePrompt`),
    edit,
    ark: selected?.provider === 'VolcEngine',
  }

  return (
    <div className="flex min-w-0 flex-col gap-space-sm">
      <SegmentedControl
        size="sm"
        className="max-w-full self-start overflow-x-auto"
        aria-label={t(`${overview}.sampleAction`)}
        value={action}
        onValueChange={setAction}
        options={actions.map((value) => ({
          value,
          label: t(`${PREFIX}.endpoints.${value}`),
        }))}
      />
      {!selected ? (
        <output className="text-sm text-fg-muted">
          {t(`${overview}.noSample`)}
        </output>
      ) : (
        <>
          {offered.length > 1 ? (
            <ModelChoice
              models={offered}
              value={sample.model}
              nameOf={nameOf}
              onChange={setChoice}
              ariaLabel={t(`${overview}.sampleModel`)}
            />
          ) : null}
          {!chat ? (
            <p className="text-xs text-fg-muted">
              {t(`${overview}.imageSetup`)}{' '}
              {edit ? t(`${overview}.editSetup`) : null}{' '}
              {edit && sample.ark ? t(`${overview}.arkEdit`) : null}
            </p>
          ) : null}
          <CodeSamples
            label={t(`${overview}.samplesLabel`)}
            copyLabel={t(`${overview}.copySample`)}
            samples={[
              {
                id: 'python',
                label: 'Python',
                code: chat ? pythonSample(sample) : pythonImageSample(sample),
              },
              {
                id: 'curl',
                label: 'curl',
                code: chat ? curlSample(sample) : curlImageSample(sample),
                note: chat ? undefined : t(`${overview}.curlSetup`),
              },
              {
                id: 'node',
                label: 'Node.js',
                code: chat ? nodeSample(sample) : nodeImageSample(sample),
              },
            ]}
          />
        </>
      )}
    </div>
  )
}

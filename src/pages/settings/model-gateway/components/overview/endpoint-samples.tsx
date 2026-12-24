import { useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { videoSizes } from '@/api/videos'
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
import {
  curlSpeechSample,
  curlTranscriptionSample,
  nodeRealtimeSample,
  nodeSpeechSample,
  nodeTranscriptionSample,
  pythonRealtimeSample,
  pythonSpeechSample,
  pythonTranscriptionSample,
} from '../../speech-samples'
import {
  curlVideoSample,
  nodeVideoSample,
  pythonVideoSample,
} from '../../video-samples'
import { PREFIX } from '../../utils'
import { CodeSamples } from '../code-samples'
import { ModelChoice } from '../model-choice'

const actions: SampleAction[] = [
  'chat',
  'images',
  'imageEdits',
  'videos',
  'transcriptions',
  'realtime',
  'speech',
]
const generators = {
  chat: [pythonSample, curlSample, nodeSample],
  images: [pythonImageSample, curlImageSample, nodeImageSample],
  imageEdits: [pythonImageSample, curlImageSample, nodeImageSample],
  videos: [pythonVideoSample, curlVideoSample, nodeVideoSample],
  transcriptions: [
    pythonTranscriptionSample,
    curlTranscriptionSample,
    nodeTranscriptionSample,
  ],
  // A live session is a WebSocket, which curl is not made for.
  realtime: [pythonRealtimeSample, null, nodeRealtimeSample],
  speech: [pythonSpeechSample, curlSpeechSample, nodeSpeechSample],
} as const
/** What the caller has to know before running a sample that costs money. */
const setups = {
  images: 'imageSetup',
  imageEdits: 'imageSetup',
  videos: 'videoSetup',
  transcriptions: 'transcriptionSetup',
  realtime: 'realtimeSetup',
  speech: 'speechSetup',
} as const
/** Samples whose curl form needs Python to read the answer. */
const needsPython: readonly SampleAction[] = ['images', 'imageEdits', 'videos']
const overview = `${PREFIX}.overview`

function promptOf(t: TFunction, action: SampleAction): string {
  if (action === 'images') return t(`${overview}.generatePrompt`)
  if (action === 'imageEdits') return t(`${overview}.editPrompt`)
  if (action === 'videos') return t(`${overview}.videoPrompt`)
  if (action === 'speech') return t(`${overview}.speechPrompt`)
  return t(`${overview}.samplePrompt`)
}

interface EndpointSamplesProps {
  baseUrl: string
  models: GatewayCatalogModel[]
  /** The key dialog already offers chat and lists just its granted models. */
  mediaOnly?: boolean
}

export function EndpointSamples({
  baseUrl,
  models,
  mediaOnly,
}: EndpointSamplesProps) {
  const { t, i18n } = useTranslation()
  const available = actions.filter(
    (item) =>
      (!mediaOnly || item !== 'chat') && sampleModels(models, item).length,
  )
  const options = mediaOnly ? available : actions
  const [chosen, setAction] = useState<SampleAction>()
  const action =
    chosen && options.includes(chosen) ? chosen : (available[0] ?? 'chat')
  const [python, curl, node] = generators[action]
  const [choice, setChoice] = useState('')
  const offered = sampleModels(models, action)
  const nameOf =
    action === 'images' || action === 'imageEdits'
      ? imageCallName
      : (item: GatewayCatalogModel) => item.call_name
  const selected = offered.find((item) => nameOf(item) === choice) ?? offered[0]
  const edit = action === 'imageEdits'
  const sample = {
    baseUrl: baseUrl.replace(/\/+$/, ''),
    apiKey: t(`${overview}.sampleKey`),
    model: selected ? nameOf(selected) : '',
    prompt: promptOf(t, action),
    videoSize: selected
      ? videoSizes({
          provider_name: selected.provider,
          name: selected.model_name,
        })[0]
      : '1280x720',
    edit,
    provider: selected?.provider ?? '',
    upstream: selected?.model_name ?? '',
    ark: selected?.provider === 'VolcEngine',
  }

  if (!options.length) return null
  const content = (
    <div className="flex min-w-0 flex-col gap-space-sm">
      {options.length === 1 ? (
        <span className="text-sm font-medium text-fg">
          {t(`${PREFIX}.endpoints.${action}`)}
        </span>
      ) : (
        <SegmentedControl<SampleAction>
          size="sm"
          className="flex-wrap self-start"
          aria-label={t(`${overview}.sampleAction`)}
          value={action}
          onValueChange={setAction}
          options={options.map((value) => ({
            value,
            label: t(`${PREFIX}.endpoints.${value}`),
          }))}
        />
      )}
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
          {action !== 'chat' ? (
            <p className="text-xs text-fg-muted">
              {t(`${overview}.${setups[action]}`)}{' '}
              {edit ? t(`${overview}.editSetup`) : null}{' '}
              {edit && sample.ark ? t(`${overview}.arkEdit`) : null}
            </p>
          ) : null}
          <CodeSamples
            copyScope={`${i18n.language}:${action}:${sample.model}`}
            label={t(`${overview}.samplesLabel`)}
            copyLabel={t(`${overview}.copySample`)}
            samples={[
              {
                id: 'python',
                label: 'Python',
                code: python(sample),
              },
              ...(curl
                ? [
                    {
                      id: 'curl',
                      label: 'curl',
                      code: curl(sample),
                      note: needsPython.includes(action)
                        ? t(`${overview}.curlSetup`)
                        : undefined,
                    },
                  ]
                : []),
              {
                id: 'node',
                label: 'Node.js',
                code: node(sample),
              },
            ]}
          />
        </>
      )}
    </div>
  )
  if (!mediaOnly) return content
  return (
    <details className="rounded-radius-lg border border-line-subtle p-space-md">
      <summary className="cursor-pointer text-sm font-medium text-fg">
        {t(`${overview}.mediaSamples`)}
      </summary>
      <div className="mt-space-md">{content}</div>
    </details>
  )
}

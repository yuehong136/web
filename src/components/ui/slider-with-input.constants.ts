/** Ranges of the model parameters. Their names and hints are copy: `chat.llmParameters`. */
export const SLIDER_PRESETS = {
  temperature: {
    min: 0,
    max: 2,
    step: 0.01,
    default: 0.5,
    precision: 2,
  },
  topP: {
    min: 0,
    max: 1,
    step: 0.01,
    default: 0.85,
    precision: 2,
  },
  presencePenalty: {
    min: 0,
    max: 2,
    step: 0.01,
    default: 0.2,
    precision: 2,
  },
  frequencyPenalty: {
    min: 0,
    max: 2,
    step: 0.01,
    default: 0.3,
    precision: 2,
  },
  maxTokens: {
    min: 1,
    max: 128000,
    step: 1,
    default: 4096,
    inputOnly: true,
    inputWidth: 100,
    precision: 0,
  },
} as const

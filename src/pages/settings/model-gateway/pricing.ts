import type { TFunction } from 'i18next'
import type {
  GatewayCatalogModel,
  GatewayCatalogModelUpdate,
  GatewayPricing,
} from '@/api/model-gateway'
import { getCurrentLanguage } from '@/locales/i18n'
import { PREFIX, formatCost } from './utils'

export { formatCost }

const MILLION = 1_000_000

/** A per-token rate as its price per million tokens: "$0.40". */
export const formatRate = (perToken: number | null): string =>
  formatCost((perToken ?? 0) * MILLION)

/** A model whose answers are images, charged by the image tokens it makes. */
export const makesImages = (modelTypes: readonly string[] | undefined) =>
  Boolean(modelTypes?.includes('image_generation'))

/** A model whose input is speech: its audio tokens, where it counts any, are the rate that matters. */
export const hearsSpeech = (modelTypes: readonly string[] | undefined) =>
  Boolean(modelTypes?.includes('speech2text'))

/** A model that reads a text aloud, charged by the length of the text or by the audio tokens it makes. */
export const makesSpeech = (modelTypes: readonly string[] | undefined) =>
  Boolean(modelTypes?.includes('tts'))

/** What an image token is charged at: its own rate where the price lists one, else like text. */
const imageRates = (pricing: GatewayPricing) => ({
  input: pricing.input_cost_per_image_token ?? pricing.input_cost_per_token,
  output: pricing.output_cost_per_image_token ?? pricing.output_cost_per_token,
})

/**
 * The input and output rate a price is summed up by. An image model reads a
 * prompt and makes image tokens, so its output rate is the image one: the
 * text output rate, which such a model has none of, would read as free. The
 * server lists a rate for audio made only for a model that reads aloud, whose
 * output is that.
 */
export function headlineRates(pricing: GatewayPricing, imageModel = false) {
  return {
    input: pricing.input_cost_per_token,
    output: imageModel
      ? imageRates(pricing).output
      : (pricing.output_cost_per_audio_token ?? pricing.output_cost_per_token),
  }
}

/**
 * What a model priced by the image charges for one it makes: "$0.0186" when
 * every size costs the same, "$0.0186 – $0.0329" from the smallest to the
 * largest; `null` for a model priced by the token.
 */
export function perImagePrice(pricing: GatewayPricing): string | null {
  if (!pricing.output_cost_per_image) return null
  const [lowest, highest] = pricing.output_cost_per_image
  return lowest === highest
    ? formatCost(lowest)
    : `${formatCost(lowest)} – ${formatCost(highest)}`
}

/** What a minute of audio costs, where a transcription is charged by time; `null` for any other model. */
export const perMinutePrice = (pricing: GatewayPricing): string | null =>
  pricing.cost_per_second && pricing.input_cost_per_token === null
    ? formatCost(pricing.cost_per_second * 60)
    : null

/** What a million characters cost, where speech is charged by the length of its text; `null` for any other model. */
export const perCharactersPrice = (pricing: GatewayPricing): string | null =>
  pricing.input_cost_per_character && pricing.input_cost_per_token === null
    ? formatRate(pricing.input_cost_per_character)
    : null

/** "$0.04 / image", "$0.0045 / min" or "$15.00 / 1M chars": the price of a model that has none per token. */
export function unitPrice(
  t: TFunction,
  pricing: GatewayPricing,
): string | null {
  const perImage = perImagePrice(pricing)
  if (perImage) return t(`${PREFIX}.models.pricePerImage`, { price: perImage })
  const perMinute = perMinutePrice(pricing)
  if (perMinute)
    return t(`${PREFIX}.models.pricePerMinute`, { price: perMinute })
  const perCharacters = perCharactersPrice(pricing)
  return perCharacters
    ? t(`${PREFIX}.models.pricePerCharacters`, { price: perCharacters })
    : null
}

/**
 * "$0.40 / $1.20": input and output per million tokens; for a model priced by
 * the image, by time or by the length of a text, what one image, a minute or a
 * million characters cost; `null` unpriced.
 */
export function priceSummary(
  t: TFunction,
  pricing: GatewayPricing | null | undefined,
  imageModel = false,
) {
  if (!pricing) return null
  const perUnit = unitPrice(t, pricing)
  if (perUnit) return perUnit
  const rates = headlineRates(pricing, imageModel)
  return `${formatRate(rates.input)} / ${formatRate(rates.output)}`
}

/** What an image model is charged at, for the hint beside its price. */
export function imagePriceHint(t: TFunction, pricing: GatewayPricing): string {
  const perImage = perImagePrice(pricing)
  if (perImage)
    return t(`${PREFIX}.models.priceHintPerImage`, {
      input: formatCost(pricing.input_cost_per_image ?? 0),
      output: perImage,
    })
  const image = imageRates(pricing)
  return t(`${PREFIX}.models.priceHintImage`, {
    textInput: formatRate(pricing.input_cost_per_token),
    imageInput: formatRate(image.input),
    imageOutput: formatRate(image.output),
  })
}

/** What a model that reads aloud is charged at, for the hint beside its price. */
export function readAloudPriceHint(
  t: TFunction,
  pricing: GatewayPricing,
): string {
  if (perCharactersPrice(pricing))
    return t(`${PREFIX}.models.priceHintPerCharacters`)
  return t(`${PREFIX}.models.priceHintSpeech`, {
    textInput: formatRate(pricing.input_cost_per_token),
    audioOutput: formatRate(headlineRates(pricing).output),
  })
}

/** What a speech model is charged at, for the hint beside its price. */
export function speechPriceHint(t: TFunction, pricing: GatewayPricing): string {
  if (perMinutePrice(pricing)) return t(`${PREFIX}.models.priceHintPerMinute`)
  return t(`${PREFIX}.models.priceHintAudio`, {
    audioInput: formatRate(
      pricing.input_cost_per_audio_token ?? pricing.input_cost_per_token,
    ),
    textInput: formatRate(pricing.input_cost_per_token),
    output: formatRate(pricing.output_cost_per_token),
  })
}

/** The hint of a model whose price is not simply one of text tokens; `null` for every other. */
export function mediaPriceHint(
  t: TFunction,
  pricing: GatewayPricing,
  modelTypes: readonly string[] | undefined,
): string | null {
  if (makesImages(modelTypes) || perImagePrice(pricing))
    return imagePriceHint(t, pricing)
  if (makesSpeech(modelTypes)) return readAloudPriceHint(t, pricing)
  return hearsSpeech(modelTypes) ? speechPriceHint(t, pricing) : null
}

/** "128K context", from LiteLLM's listing of the model. */
export function contextSummary(
  t: TFunction,
  model: Pick<GatewayCatalogModel, 'max_input_tokens'>,
): string | null {
  if (!model.max_input_tokens) return null
  return t(`${PREFIX}.models.contextWindow`, {
    value: new Intl.NumberFormat(getCurrentLanguage(), {
      notation: 'compact',
      maximumFractionDigits: 0,
    }).format(model.max_input_tokens),
  })
}

/** The operator's price as typed: US dollars per million tokens. */
export interface PriceDraft {
  input: string
  output: string
  cacheRead: string
}

const draftValue = (perToken: number | null | undefined): string =>
  perToken === null || perToken === undefined
    ? ''
    : String(Number((perToken * MILLION).toFixed(6)))

export const priceDraftOf = (model: GatewayCatalogModel): PriceDraft => ({
  input: draftValue(model.custom_pricing?.input_cost_per_token),
  output: draftValue(model.custom_pricing?.output_cost_per_token),
  cacheRead: draftValue(model.custom_pricing?.cache_read_input_token_cost),
})

/**
 * A price per million tokens as an exact per-token decimal string, shifting
 * the decimal point instead of dividing. `''` is "not set"; anything that is
 * not a plain non-negative decimal with at most six places is `undefined`.
 */
export function perTokenOf(perMillion: string): string | null | undefined {
  const text = perMillion.trim()
  if (text === '') return null
  const match = /^(\d{1,6})(?:\.(\d{1,6}))?$/.exec(text)
  if (!match) return undefined
  // Six places to the left: the last six whole digits join the fraction.
  const padded = match[1].padStart(7, '0')
  const whole = String(Number(padded.slice(0, -6)))
  const fraction = (padded.slice(-6) + (match[2] ?? '')).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

type PriceUpdate = Pick<
  GatewayCatalogModelUpdate,
  | 'input_cost_per_token'
  | 'output_cost_per_token'
  | 'cache_read_input_token_cost'
>

/**
 * The price fields to send for a draft: all three together, because the
 * server reads them as one price. `null` when the draft is invalid — a bad
 * number, or an output or cache rate without an input rate.
 */
export function parsePriceDraft(draft: PriceDraft): PriceUpdate | null {
  const input = perTokenOf(draft.input)
  const output = perTokenOf(draft.output)
  const cacheRead = perTokenOf(draft.cacheRead)
  if (input === undefined || output === undefined || cacheRead === undefined)
    return null
  if (input === null && (output !== null || cacheRead !== null)) return null
  return {
    input_cost_per_token: input,
    output_cost_per_token: output,
    cache_read_input_token_cost: cacheRead,
  }
}

export const samePriceDraft = (a: PriceDraft, b: PriceDraft) =>
  a.input.trim() === b.input.trim() &&
  a.output.trim() === b.output.trim() &&
  a.cacheRead.trim() === b.cacheRead.trim()

import { beforeAll, expect, it } from 'vitest'
import type { GatewayCatalogModel } from '@/api/model-gateway'
import i18n, { setProductLanguage } from '@/locales/i18n'
import {
  formatCost,
  formatRate,
  headlineRates,
  imagePriceHint,
  makesImages,
  mediaPriceHint,
  parsePriceDraft,
  perImagePrice,
  perCharactersPrice,
  perMinutePrice,
  perTokenOf,
  priceDraftOf,
  priceSummary,
} from '../pricing'

beforeAll(() => setProductLanguage('en-US'))

it('shows a cost with the decimals its size needs', () => {
  expect(formatCost(12.345)).toBe('$12.35')
  expect(formatCost(0.4)).toBe('$0.40')
  expect(formatCost(0.0042)).toBe('$0.0042')
  expect(formatCost(0.000007)).toBe('$0.000007')
  expect(formatCost(0)).toBe('$0.00')
})

it('shows per-token rates as prices per million tokens', () => {
  expect(formatRate(4e-7)).toBe('$0.40')
  expect(
    priceSummary(i18n.t, {
      source: 'litellm',
      input_cost_per_token: 2.5e-6,
      output_cost_per_token: 1e-5,
      cache_read_input_token_cost: null,
      tiered: false,
    }),
  ).toBe('$2.50 / $10.00')
  expect(priceSummary(i18n.t, null)).toBe(null)
})

it("sums an image model's price up by what the images it makes cost", () => {
  const listed = {
    source: 'litellm',
    input_cost_per_token: 5e-6,
    // The model answers with no text: read alone, this is "free".
    output_cost_per_token: 0,
    cache_read_input_token_cost: null,
    input_cost_per_image_token: 8e-6,
    output_cost_per_image_token: 3e-5,
    tiered: false,
  }
  expect(makesImages(['image_generation'])).toBe(true)
  expect(makesImages(['chat', 'image2text'])).toBe(false)
  expect(priceSummary(i18n.t, listed, true)).toBe('$5.00 / $30.00')
  expect(imagePriceHint(i18n.t, listed)).toBe(
    'US dollars per million tokens: text input $5.00 · image input $8.00 · image output $30.00',
  )
  // A chat model's output is text whatever its price lists for images.
  expect(priceSummary(i18n.t, listed)).toBe('$5.00 / $0.00')

  // A price without image rates charges image tokens like text: the
  // operator's own price, or a backend that does not list them yet.
  const custom = {
    source: 'custom',
    input_cost_per_token: 1e-6,
    output_cost_per_token: 2e-6,
    cache_read_input_token_cost: null,
    tiered: false,
  }
  expect(headlineRates(custom, true)).toEqual({ input: 1e-6, output: 2e-6 })
  expect(
    headlineRates(
      {
        ...custom,
        input_cost_per_image_token: null,
        output_cost_per_image_token: null,
      },
      true,
    ),
  ).toEqual({ input: 1e-6, output: 2e-6 })
})

it('shows a model priced by the image as what one image costs', () => {
  const listed = {
    source: 'litellm',
    // Nothing is charged per token: the summary must not read "$0.00 / $0.00".
    input_cost_per_token: null,
    output_cost_per_token: null,
    cache_read_input_token_cost: null,
    input_cost_per_image_token: null,
    output_cost_per_image_token: null,
    input_cost_per_image: 0.007142857,
    output_cost_per_image: [0.018571429, 0.032857143] as [number, number],
    tiered: false,
  }
  expect(perImagePrice(listed)).toBe('$0.0186 – $0.0329')
  expect(priceSummary(i18n.t, listed, true)).toBe('$0.0186 – $0.0329 / image')
  expect(imagePriceHint(i18n.t, listed)).toBe(
    'US dollars per image: $0.007143 for each image given · $0.0186 – $0.0329 for each image made, by its pixels',
  )
  // One price for every size is one number, and no price per image is none.
  expect(
    perImagePrice({ ...listed, output_cost_per_image: [0.04, 0.04] }),
  ).toBe('$0.04')
  expect(perImagePrice({ ...listed, output_cost_per_image: null })).toBe(null)
  expect(formatRate(null)).toBe('$0.00')
})

it('shows a transcription charged by time as what a minute costs', () => {
  const listed = {
    source: 'litellm',
    input_cost_per_token: null,
    output_cost_per_token: null,
    cache_read_input_token_cost: null,
    cost_per_second: 0.000283333333333,
    tiered: false,
  }
  expect(priceSummary(i18n.t, listed)).toBe('$0.017 / min')
  expect(priceSummary(i18n.t, { ...listed, cost_per_second: 7.5e-5 })).toBe(
    '$0.0045 / min',
  )
  expect(mediaPriceHint(i18n.t, listed, ['speech2text'])).toBe(
    'US dollars, charged by the length of the audio',
  )

  // One that counts tokens is priced by them, and its audio has a rate of its own.
  const counted = {
    ...listed,
    input_cost_per_token: 2.5e-6,
    output_cost_per_token: 1e-5,
    input_cost_per_audio_token: 6e-6,
  }
  expect(perMinutePrice(counted)).toBe(null)
  expect(priceSummary(i18n.t, counted)).toBe('$2.50 / $10.00')
  expect(mediaPriceHint(i18n.t, counted, ['speech2text'])).toBe(
    'US dollars per million tokens: audio input $6.00 · text input $2.50 · text output $10.00',
  )
  // A chat model that also hears is still priced as a chat model here.
  expect(mediaPriceHint(i18n.t, counted, ['chat'])).toBe(null)
})

it('shows a model that reads aloud by the sound it makes or the text it is given', () => {
  // OpenAI's gpt-realtime-2.1-mini, whose text output is not what it is called for.
  const spoken = {
    source: 'litellm',
    input_cost_per_token: 6e-7,
    output_cost_per_token: 2.4e-6,
    cache_read_input_token_cost: 6e-8,
    input_cost_per_character: null,
    output_cost_per_audio_token: 2e-5,
    tiered: false,
  }
  expect(perCharactersPrice(spoken)).toBe(null)
  expect(priceSummary(i18n.t, spoken)).toBe('$0.60 / $20.00')
  expect(mediaPriceHint(i18n.t, spoken, ['tts'])).toBe(
    'US dollars per million tokens: text input $0.60 · audio output $20.00',
  )
  // An own price is one rate for all that comes out.
  const own = { ...spoken, source: 'custom', output_cost_per_audio_token: null }
  expect(priceSummary(i18n.t, own)).toBe('$0.60 / $2.40')
  expect(mediaPriceHint(i18n.t, own, ['tts'])).toBe(
    'US dollars per million tokens: text input $0.60 · audio output $2.40',
  )

  const byLength = {
    ...spoken,
    input_cost_per_token: null,
    output_cost_per_token: null,
    cache_read_input_token_cost: null,
    input_cost_per_character: 1.5e-5,
    output_cost_per_audio_token: null,
  }
  expect(priceSummary(i18n.t, byLength)).toBe('$15.00 / 1M chars')
  expect(mediaPriceHint(i18n.t, byLength, ['tts'])).toBe(
    'US dollars per million characters of the text read aloud',
  )
})

it('turns a price per million into an exact per-token decimal', () => {
  expect(perTokenOf('1')).toBe('0.000001')
  expect(perTokenOf('0.4')).toBe('0.0000004')
  expect(perTokenOf('2.50')).toBe('0.0000025')
  expect(perTokenOf('250000')).toBe('0.25')
  expect(perTokenOf('0.000001')).toBe('0.000000000001')
  expect(perTokenOf('0')).toBe('0')
  expect(perTokenOf('  ')).toBe(null)
  for (const bad of ['-1', '1e3', 'abc', '1.0000001', '1.', '.5', '1250000'])
    expect(perTokenOf(bad)).toBe(undefined)
})

it('sends the three rates as one price and rejects a price without an input rate', () => {
  expect(
    parsePriceDraft({ input: '0.4', output: '1.2', cacheRead: '' }),
  ).toEqual({
    input_cost_per_token: '0.0000004',
    output_cost_per_token: '0.0000012',
    cache_read_input_token_cost: null,
  })
  expect(parsePriceDraft({ input: '', output: '', cacheRead: '' })).toEqual({
    input_cost_per_token: null,
    output_cost_per_token: null,
    cache_read_input_token_cost: null,
  })
  expect(parsePriceDraft({ input: '', output: '1.2', cacheRead: '' })).toBe(
    null,
  )
  expect(parsePriceDraft({ input: 'x', output: '', cacheRead: '' })).toBe(null)
})

it('reads the saved price back as the per-million figures that were typed', () => {
  const model = {
    custom_pricing: {
      input_cost_per_token: 4e-7,
      output_cost_per_token: 1.2e-6,
      cache_read_input_token_cost: null,
    },
  } as GatewayCatalogModel
  expect(priceDraftOf(model)).toEqual({
    input: '0.4',
    output: '1.2',
    cacheRead: '',
  })
  expect(priceDraftOf({} as GatewayCatalogModel)).toEqual({
    input: '',
    output: '',
    cacheRead: '',
  })
})

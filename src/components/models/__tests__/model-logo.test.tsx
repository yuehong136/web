import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { MODEL_FAMILIES, modelFamily } from '../model-families'
import { ModelLogo, chooseModelLogo } from '../model-logo'
import { formatTokenCount } from '../token-count'

const brand = (model: string) => modelFamily(model)?.brand ?? null
const choice = (spellings: string[], provider?: string) => {
  const picked = chooseModelLogo(spellings, provider)
  return picked.kind === 'family'
    ? `family:${picked.brand}`
    : picked.kind === 'provider'
      ? `provider:${picked.provider}`
      : picked.kind
}

describe('model families', () => {
  it('takes the first family in @lobehub/icons order', () => {
    expect(brand('gpt-6.2-sol')).toBe('OpenAI')
    expect(brand('o3-mini')).toBe('OpenAI')
    // GLM vision models, then GLM 4 and 5 under Z.ai, then the rest.
    expect(brand('glm-4.5v')).toBe('GLM-V')
    expect(brand('glm-5.1')).toBe('Z.ai')
    expect(brand('zai-org/GLM-5.1')).toBe('Z.ai')
    expect(brand('glm-asr')).toBe('ChatGLM')
    // Gemini image models before Gemini, Gemma on its own.
    expect(brand('gemini-2.5-flash-image')).toBe('Nano Banana')
    expect(brand('gemini-3.8-flash')).toBe('Gemini')
    expect(brand('google/gemma-4-31B-it')).toBe('Gemma')
    expect(brand('Qwen/Qwen3.5-27B')).toBe('Qwen')
    expect(brand('kimi-k3')).toBe('Moonshot')
    expect(brand('tencent/Hy3')).toBe('Hunyuan')
    expect(brand('meta/llama-4-scout-instruct')).toBe('Meta')
    expect(brand('BAAI/bge-m3')).toBe('BAAI')
    expect(brand('doubao-seedream-5-5')).toBe('Jimeng')
    expect(brand('seed-tts-2.0')).toBe('Doubao')
    expect(brand('rerank-2.5')).toBeNull()
  })

  it('keeps vendor ids that look like OpenAI platform names with their makers', () => {
    expect(brand('text-embedding-v4')).toBe('Qwen')
    expect(brand('step-tts-mini')).toBe('Stepfun')
    expect(brand('text-embedding-3-large')).toBe('OpenAI')
    expect(brand('tts-1')).toBe('OpenAI')
  })

  it('does not treat a speech capability in a model name as its maker', () => {
    expect(brand('qwen3-tts-instruct-flash-realtime')).toBe('Qwen')
    expect(brand('qwen3-tts-vc-2026-01-22')).toBe('Qwen')
    expect(brand('Qwen/Qwen3-TTS-Flash')).toBe('Qwen')
    expect(brand('qwen/qwen3-s2s-flash-realtime-2025-09-22')).toBe('Qwen')
    expect(brand('IndexTeam/IndexTTS-2')).not.toBe('OpenAI')
    expect(brand('FunAudioLLM/CosyVoice2-0.5B')).not.toBe('Udio')
    expect(brand('udio/udio-v1')).toBe('Udio')
    expect(brand('relay/tts-1-hd')).toBe('OpenAI')
    expect(brand('gpt-4o-mini-tts')).toBe('OpenAI')
  })

  it('names every family and compiles every keyword', () => {
    for (const family of MODEL_FAMILIES) {
      expect(family.brand).not.toBe('')
      expect(family.pattern.flags).toContain('i')
    }
  })
})

describe('chooseModelLogo', () => {
  it('prefers the model family, then a brand in the name, then the provider', () => {
    expect(choice(['glm-5.1', 'zai-org/GLM-5.1'], 'ZHIPU-AI')).toBe(
      'family:Z.ai',
    )
    // The first spelling in a family decides.
    expect(choice(['custom-name', 'Qwen/Qwen3-8B'], 'SILICONFLOW')).toBe(
      'family:Qwen',
    )
    expect(choice(['nvidia/embed-qa-4'], 'NVIDIA')).toBe('name')
    expect(choice(['rerank-2.5'], 'Voyage AI')).toBe('provider:Voyage AI')
    expect(choice(['rerank-2.5'])).toBe('none')
  })

  it('shows the provider for a family that has no mark', () => {
    expect(modelFamily('dolphin3.0-r1')?.logo).toBeNull()
    expect(choice(['dolphin3.0-r1'], 'OpenRouter')).toBe('provider:OpenRouter')
  })
})

describe('ModelLogo', () => {
  it("names the family's maker and leaves name-only brands to the text beside it", async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const container = document.createElement('div')
    const root = createRoot(container)
    await act(async () =>
      root.render(
        <>
          <ModelLogo spellings={['claude-opus-5-5']} provider="Anthropic" />
          <ModelLogo spellings={['glm-5.1']} provider="ZHIPU-AI" />
          <ModelLogo spellings={['nvidia/embed-qa-4']} provider="NVIDIA" />
        </>,
      ),
    )
    const [claude, glm, nvidia] = container.querySelectorAll(
      '[data-slot="provider-logo"]',
    )
    expect(claude.querySelector('img')?.getAttribute('alt')).toBe('Claude')
    expect(glm.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Z.ai',
    )
    expect(nvidia.querySelector('img')?.getAttribute('alt')).toBe('')
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  })
})

describe('formatTokenCount', () => {
  it('writes sizes the way LobeHub does, and small counts as they are', () => {
    expect(formatTokenCount(512)).toBe('512')
    expect(formatTokenCount(4000)).toBe('4K')
    expect(formatTokenCount(8192)).toBe('8K')
    expect(formatTokenCount(32768)).toBe('32K')
    expect(formatTokenCount(65536)).toBe('64K')
    expect(formatTokenCount(131072)).toBe('128K')
    expect(formatTokenCount(200000)).toBe('200K')
    expect(formatTokenCount(262144)).toBe('262K')
    expect(formatTokenCount(1048576)).toBe('1M')
    expect(formatTokenCount(1050000)).toBe('1M')
  })
})

/**
 * Brand marks of model families, matched the way @lobehub/icons ModelIcon
 * matches them: the lowercased model id takes the first family any of whose
 * keywords (regular expressions) it matches. Families and keywords are
 * lobehub/lobe-icons src/features/modelConfig.ts at 2d693dea4b, in its order,
 * with local corrections for ambiguous names; brands are its toc.json full titles.
 *
 * A brand the app already draws keeps the app's own file, so a mark looks the
 * same on model rows and provider lines. Other marks come from
 * @lobehub/icons-static-svg, in colour when that file is at most 8 KiB, else
 * single-colour; a family whose marks are all larger keeps its place in the
 * order without a mark. Marks painted in dark colours only vanish on the dark
 * theme's tiles, so those brands (BAAI, Fireworks, GLM-V, Grok, Voyage) take
 * their single-colour @lobehub mark, drawn in the text colour.
 */
import {
  LOBE_LOGOS,
  localProviderLogo,
  type LogoFile,
} from '@/components/ui/provider-logo-sources'
import aceLogo from '@lobehub/icons-static-svg/icons/ace.svg?url&no-inline'
import adobeColorLogo from '@lobehub/icons-static-svg/icons/adobe-color.svg?url&no-inline'
import ai2ColorLogo from '@lobehub/icons-static-svg/icons/ai2-color.svg?url&no-inline'
import ai21Logo from '@lobehub/icons-static-svg/icons/ai21.svg?url&no-inline'
import ai360ColorLogo from '@lobehub/icons-static-svg/icons/ai360-color.svg?url&no-inline'
import aihubmixColorLogo from '@lobehub/icons-static-svg/icons/aihubmix-color.svg?url&no-inline'
import aimassColorLogo from '@lobehub/icons-static-svg/icons/aimass-color.svg?url&no-inline'
import arceeColorLogo from '@lobehub/icons-static-svg/icons/arcee-color.svg?url&no-inline'
import assemblyaiColorLogo from '@lobehub/icons-static-svg/icons/assemblyai-color.svg?url&no-inline'
import ayaColorLogo from '@lobehub/icons-static-svg/icons/aya-color.svg?url&no-inline'
import baaiLogo from '@lobehub/icons-static-svg/icons/baai.svg?url&no-inline'
import bilibiliColorLogo from '@lobehub/icons-static-svg/icons/bilibili-color.svg?url&no-inline'
import bilibiliindexLogo from '@lobehub/icons-static-svg/icons/bilibiliindex.svg?url&no-inline'
import burncloudColorLogo from '@lobehub/icons-static-svg/icons/burncloud-color.svg?url&no-inline'
import codegeexColorLogo from '@lobehub/icons-static-svg/icons/codegeex-color.svg?url&no-inline'
import cursorLogo from '@lobehub/icons-static-svg/icons/cursor.svg?url&no-inline'
import dalleColorLogo from '@lobehub/icons-static-svg/icons/dalle-color.svg?url&no-inline'
import dbrxColorLogo from '@lobehub/icons-static-svg/icons/dbrx-color.svg?url&no-inline'
import deepcogitoColorLogo from '@lobehub/icons-static-svg/icons/deepcogito-color.svg?url&no-inline'
import deepmindColorLogo from '@lobehub/icons-static-svg/icons/deepmind-color.svg?url&no-inline'
import elevenlabsLogo from '@lobehub/icons-static-svg/icons/elevenlabs.svg?url&no-inline'
import essentialaiColorLogo from '@lobehub/icons-static-svg/icons/essentialai-color.svg?url&no-inline'
import fireworksLogo from '@lobehub/icons-static-svg/icons/fireworks.svg?url&no-inline'
import fluxLogo from '@lobehub/icons-static-svg/icons/flux.svg?url&no-inline'
import gemmaColorLogo from '@lobehub/icons-static-svg/icons/gemma-color.svg?url&no-inline'
import glmvLogo from '@lobehub/icons-static-svg/icons/glmv.svg?url&no-inline'
import grokLogo from '@lobehub/icons-static-svg/icons/grok.svg?url&no-inline'
import ibmLogo from '@lobehub/icons-static-svg/icons/ibm.svg?url&no-inline'
import ideogramLogo from '@lobehub/icons-static-svg/icons/ideogram.svg?url&no-inline'
import inceptionLogo from '@lobehub/icons-static-svg/icons/inception.svg?url&no-inline'
import inflectionLogo from '@lobehub/icons-static-svg/icons/inflection.svg?url&no-inline'
import internlmColorLogo from '@lobehub/icons-static-svg/icons/internlm-color.svg?url&no-inline'
import jimengColorLogo from '@lobehub/icons-static-svg/icons/jimeng-color.svg?url&no-inline'
import klingColorLogo from '@lobehub/icons-static-svg/icons/kling-color.svg?url&no-inline'
import kolorsColorLogo from '@lobehub/icons-static-svg/icons/kolors-color.svg?url&no-inline'
import kwaipilotColorLogo from '@lobehub/icons-static-svg/icons/kwaipilot-color.svg?url&no-inline'
import lgColorLogo from '@lobehub/icons-static-svg/icons/lg-color.svg?url&no-inline'
import liquidLogo from '@lobehub/icons-static-svg/icons/liquid.svg?url&no-inline'
import llavaLogo from '@lobehub/icons-static-svg/icons/llava.svg?url&no-inline'
import menloColorLogo from '@lobehub/icons-static-svg/icons/menlo-color.svg?url&no-inline'
import morphColorLogo from '@lobehub/icons-static-svg/icons/morph-color.svg?url&no-inline'
import museColorLogo from '@lobehub/icons-static-svg/icons/muse-color.svg?url&no-inline'
import nanobananaColorLogo from '@lobehub/icons-static-svg/icons/nanobanana-color.svg?url&no-inline'
import novaColorLogo from '@lobehub/icons-static-svg/icons/nova-color.svg?url&no-inline'
import openchatColorLogo from '@lobehub/icons-static-svg/icons/openchat-color.svg?url&no-inline'
import palmColorLogo from '@lobehub/icons-static-svg/icons/palm-color.svg?url&no-inline'
import perplexityColorLogo from '@lobehub/icons-static-svg/icons/perplexity-color.svg?url&no-inline'
import phindLogo from '@lobehub/icons-static-svg/icons/phind.svg?url&no-inline'
import qiniuColorLogo from '@lobehub/icons-static-svg/icons/qiniu-color.svg?url&no-inline'
import relaceLogo from '@lobehub/icons-static-svg/icons/relace.svg?url&no-inline'
import rwkvColorLogo from '@lobehub/icons-static-svg/icons/rwkv-color.svg?url&no-inline'
import skyworkColorLogo from '@lobehub/icons-static-svg/icons/skywork-color.svg?url&no-inline'
import soraColorLogo from '@lobehub/icons-static-svg/icons/sora-color.svg?url&no-inline'
import stabilityColorLogo from '@lobehub/icons-static-svg/icons/stability-color.svg?url&no-inline'
import sunoLogo from '@lobehub/icons-static-svg/icons/suno.svg?url&no-inline'
import tiiColorLogo from '@lobehub/icons-static-svg/icons/tii-color.svg?url&no-inline'
import typesafeaiLogo from '@lobehub/icons-static-svg/icons/typesafeai.svg?url&no-inline'
import udioColorLogo from '@lobehub/icons-static-svg/icons/udio-color.svg?url&no-inline'
import unionalphaColorLogo from '@lobehub/icons-static-svg/icons/unionalpha-color.svg?url&no-inline'
import v0Logo from '@lobehub/icons-static-svg/icons/v0.svg?url&no-inline'
import voyageLogo from '@lobehub/icons-static-svg/icons/voyage.svg?url&no-inline'
import xiaomimimoLogo from '@lobehub/icons-static-svg/icons/xiaomimimo.svg?url&no-inline'
import zaiLogo from '@lobehub/icons-static-svg/icons/zai.svg?url&no-inline'

export interface ModelFamily {
  /** The brand as its mark names it, e.g. "Z.ai". */
  brand: string
  logo: LogoFile | null
  pattern: RegExp
}

const lobe = (key: string): LogoFile | null => LOBE_LOGOS[key] ?? null
const local = (name: string): LogoFile | null => localProviderLogo(name) ?? null
const family = (
  brand: string,
  logo: LogoFile | null,
  keywords: readonly string[],
): ModelFamily => ({
  brand,
  logo,
  pattern: new RegExp(keywords.join('|'), 'i'),
})

export const MODEL_FAMILIES: readonly ModelFamily[] = [
  // Match DashScope embedding IDs before OpenAI's text-embedding prefix.
  family('Qwen', lobe('qwen'), ['^text-embedding-v\\d']),
  family('Stepfun', local('stepfun'), ['^step-']),
  family('OpenAI', lobe('openai'), ['gpt-3']),
  family('OpenAI', lobe('openai'), ['gpt-4']),
  family('OpenAI', lobe('openai'), ['gpt-5']),
  family('Sora', { url: soraColorLogo }, ['sora']),
  family('OpenAI', lobe('openai'), ['gpt-oss']),
  family('OpenAI', lobe('openai'), [
    'o1-',
    '^o1',
    '/o1',
    'o3-',
    '^o3',
    '/o3',
    'o4-',
    '^o4',
    '/o4',
  ]),
  family('DALL·E', { url: dalleColorLogo }, ['dalle', 'dall-e']),
  family('Doubao', lobe('doubao'), ['^seed-(tts|icl)-']),
  family('OpenAI', lobe('openai'), [
    'text-embedding-',
    // TTS also describes a capability in names such as qwen3-tts-flash.
    '(^|/)tts-1(-|$)',
    'whisper-',
    'codex',
    'davinci',
    'babbage',
    'omni-moderation',
    'text-moderation',
    'text-adb',
    'text-ada',
    'computer-use',
  ]),
  family('OpenAI', lobe('openai'), ['^gpt-', '/gpt-', 'openai']),
  family('GLM-V', { url: glmvLogo, mono: true }, [
    '^glm-(.*)v',
    '/glm-(.*)v',
    '-glm-(.*)v',
  ]),
  family('Z.ai', { url: zaiLogo, mono: true }, [
    '^glm-5',
    '/glm-5',
    '/glm5',
    '-glm-4',
    '^glm-4',
    '/glm-4',
    '/glm4',
    '-glm-5',
  ]),
  family('ChatGLM', lobe('chatglm'), ['^glm-', '/glm-', 'chatglm', '-glm-']),
  family('CodeGeeX', { url: codegeexColorLogo }, ['^codegeex', '/codegeex']),
  family('Claude', lobe('claude'), ['claude']),
  family('Anthropic', lobe('anthropic'), ['anthropic']),
  family('AWS', lobe('aws'), ['titan']),
  family('Fireworks', { url: fireworksLogo, mono: true }, [
    'accounts/fireworks/models/fire',
  ]),
  family('InternLM', { url: internlmColorLogo }, ['internlm', 'internvl']),
  family('NousResearch', null, ['deephermes', 'hermes', 'genstruct', 'minos']),
  family('Nvidia', lobe('nvidia'), [
    'nemotron',
    'openreasoning',
    'nemoretriever',
    'neva-',
    'nv-',
  ]),
  family('Meta', lobe('meta'), ['llama', '/l3']),
  family('LLaVA', { url: llavaLogo, mono: true }, ['llava']),
  family('Nano Banana', { url: nanobananaColorLogo }, [
    'gemini-3.1-flash-image-preview',
    'gemini-3-pro-image-preview',
    'gemini-\\d+(?:\\.\\d+)?-(?:flash(?:-lite)?|pro)-image(?:-preview)?(?::|$)',
    'nanobanana',
    'nano-banana',
  ]),
  family('Gemini', local('gemini'), ['gemini']),
  family('DeepMind', { url: deepmindColorLogo }, [
    '^imagen-',
    '/imagen-',
    '^imagen\\d/',
    '/imagen\\d',
  ]),
  family('Gemma', { url: gemmaColorLogo }, ['gemma']),
  family('Moonshot', lobe('moonshot'), ['kimi', 'moonshot']),
  family('Qiniu', { url: qiniuColorLogo }, ['qiniu']),
  family('Qwen', lobe('qwen'), [
    'qwen',
    'qwq',
    'qvq',
    'wanx',
    'wan\\d/',
    'wan\\d\\.\\d-',
    'tongyi',
    'gte-rerank',
  ]),
  family('Minimax', lobe('minimax'), [
    'minimax',
    'abab',
    '^image-',
    '^speech-',
  ]),
  family('Mistral', lobe('mistral'), [
    'mistral',
    'mixtral',
    'codestral',
    'mathstral',
    '/mn-',
    'pixtral',
    'ministral',
    'magistral',
    'devstral',
    'voxtral',
  ]),
  family('Perplexity', { url: perplexityColorLogo }, ['pplx', 'sonar']),
  family('Yi', local('yi'), ['^yi-', '/yi-', '-yi-']),
  family('OpenRouter', lobe('openrouter'), ['^openrouter']),
  family('Relace', { url: relaceLogo, mono: true }, ['^relace-', '/relace-']),
  family('Arcee', { url: arceeColorLogo }, [
    '^trinity-',
    '/trinity-',
    'afm-4.5b',
    'caller-large',
    'spotlight',
    'maestro-reasoning',
    'virtuoso-medium-v2',
    'virtuoso-large',
    'coder-large',
    'arcee-blitz',
  ]),
  family('Essential AI', { url: essentialaiColorLogo }, ['^rnj-', '/rnj-']),
  family('Deep Cogito', { url: deepcogitoColorLogo }, [
    '^deepcogito-',
    '/deepcogito-',
    '^cogito-',
    '/cogito-',
  ]),
  family('Morph', { url: morphColorLogo }, ['^morph-', '/morph-']),
  family('Ai2', { url: ai2ColorLogo }, ['^olmo-', '/olmo-']),
  family('Inception Labs', { url: inceptionLogo, mono: true }, [
    '^mercury',
    '/mercury',
  ]),
  family('OpenChat', { url: openchatColorLogo }, ['^openchat']),
  family('Aya', { url: ayaColorLogo }, ['aya']),
  family('Cohere', lobe('cohere'), ['command']),
  family('DBRX', { url: dbrxColorLogo }, ['dbrx']),
  family('Stepfun', local('stepfun'), ['step']),
  family('AiMass', { url: aimassColorLogo }, ['taichu']),
  family('Ai360', { url: ai360ColorLogo }, ['360gpt', '360zhinao']),
  family('Baichuan', lobe('baichuan'), ['baichuan']),
  family('RWKV', { url: rwkvColorLogo }, ['rwkv', '/eagle-']),
  family('Wenxin', lobe('wenxin'), ['ernie', 'irag']),
  family('Jina AI', lobe('jina'), ['^jina', '/jina']),
  family('Jimeng', { url: jimengColorLogo }, [
    '^jimeng-',
    '/jimeng-',
    'seedream',
    'seededit',
    'seedance-',
  ]),
  family('Doubao', lobe('doubao'), ['^ep-', 'doubao-']),
  family('Kling', { url: klingColorLogo }, ['^kling', 'kling-', 'klingai']),
  family('Hunyuan', lobe('hunyuan'), ['hunyuan', 'hy3', 'hy4']),
  family('FishAudio', lobe('fishaudio'), [
    '^d_',
    '^g_',
    '^wd_',
    '^s2(\\.1)?-pro',
    '^drama-\\d',
    '^s1$',
    '^fish-audio/',
  ]),
  family('ElevenLabs', { url: elevenlabsLogo, mono: true }, ['^eleven_']),
  family('ByteDance', lobe('bytedance'), ['skylark', 'seed-', 'bytedance']),
  family('BurnCloud', { url: burncloudColorLogo }, ['burncloud']),
  family('Stability', { url: stabilityColorLogo }, [
    'stable-diffusion',
    'stable-video',
    'stable-cascade',
    'sdxl',
    'stablelm',
    '^stable-',
    '^sd3',
    '^sd2',
    '^sd1',
  ]),
  family('Flux', { url: fluxLogo, mono: true }, ['flux']),
  family('Suno', { url: sunoLogo, mono: true }, ['suno']),
  family('Microsoft', lobe('microsoft'), [
    'wizardlm',
    '/phi-',
    '^phi-',
    '-phi-',
    'mai-',
    'microsoft',
  ]),
  family('Adobe', { url: adobeColorLogo }, ['firefly']),
  family('Ai21Labs', { url: ai21Logo, mono: true }, ['jamba', '^j2-', 'ai21']),
  family('Upstage', lobe('upstage'), ['^solar-', '/solar']),
  family('PaLM', { url: palmColorLogo }, ['palm']),
  family('SenseNova', lobe('sensenova'), ['SenseChat', 'SenseNova']),
  family('Grok', { url: grokLogo, mono: true }, ['^grok-', '/grok-']),
  family('Ideogram', { url: ideogramLogo, mono: true }, [
    'ideogram',
    '^v_1',
    '^v_2',
    '^v3$',
    '^upscale$',
    '^describe$',
  ]),
  family('Muse', { url: museColorLogo }, [
    '(^|/)muse-(spark|wonder|image|video)($|-)',
  ]),
  family('Spark', lobe('spark'), [
    'spark',
    'general$',
    'generalv3$',
    'generalv3.5$',
    '4.0ultra$',
    'pro-128k$',
    '^max-32k$',
    '^lite$',
    '^x1$',
  ]),
  // A bare substring would also match the "Audio" in FunAudioLLM.
  family('Udio', { url: udioColorLogo }, ['(^|/)udio($|[-_./])']),
  family('Union Alpha', { url: unionalphaColorLogo }, [
    'union-alpha',
    'unionalpha',
    'pareto',
  ]),
  family('DeepSeek', lobe('deepseek'), ['deepseek']),
  family('Voyage', { url: voyageLogo, mono: true }, ['voyage']),
  family('AssemblyAI', { url: assemblyaiColorLogo }, ['assemblyai']),
  family('Liquid', { url: liquidLogo, mono: true }, ['liquid', 'lfm']),
  family('Inflection', { url: inflectionLogo, mono: true }, ['inflection-']),
  family('AionLabs', null, ['aion-']),
  family('AiHubMix', { url: aihubmixColorLogo }, ['aihubmix']),
  family('V0', { url: v0Logo, mono: true }, ['^v0-']),
  family('VertexAI', lobe('vertexai'), ['^veo-', '/veo-', '^veo3']),
  family('Google', lobe('google'), ['google', 'learnlm', 'nano-banana']),
  family('CogView', null, ['cogview']),
  family('Kolors', { url: kolorsColorLogo }, ['kolors']),
  family('BaiduCloud', lobe('baiducloud'), ['baidu', 'qianfan']),
  family('Phind', { url: phindLogo, mono: true }, ['phind']),
  family('Dolphin', null, ['dolphin']),
  family('IBM', { url: ibmLogo, mono: true }, ['ibm', 'granite']),
  family('Skywork', { url: skyworkColorLogo }, ['skywork']),
  family('Bilibili Index', { url: bilibiliindexLogo, mono: true }, [
    'bilibili-index',
    'index-tts',
  ]),
  family('Bilibili', { url: bilibiliColorLogo }, ['bilibili']),
  family('LG AI', { url: lgColorLogo }, ['kmmlu', 'exaone', 'lgai']),
  family('Technology Innovation Institute', { url: tiiColorLogo }, ['falcon']),
  family('MENLO', { url: menloColorLogo }, ['menlo', 'lucy', 'jan-nano']),
  family('LongCat', lobe('longcat'), ['longcat']),
  family('Kwaipilot', { url: kwaipilotColorLogo }, ['kat-']),
  family('Nova', { url: novaColorLogo }, ['^nova-', '/nova-']),
  family('Xiaomi MiMo', { url: xiaomimimoLogo, mono: true }, [
    '^mimo-',
    '/mimo-',
  ]),
  family('BAAI', { url: baaiLogo, mono: true }, [
    '^baai',
    '^bge-',
    '/bge-',
    'touchd',
    'robobrain',
  ]),
  family('ACE', { url: aceLogo, mono: true }, ['ace-step']),
  family('Cursor', { url: cursorLogo, mono: true }, [
    '^composer',
    '/composer',
    '-composer',
  ]),
  family('TypeSafe AI', { url: typesafeaiLogo, mono: true }, [
    '(^|/)jev($|-)',
    'typesafe',
  ]),
]

/** The family a model id belongs to, or null when no keyword matches. */
export function modelFamily(model: string): ModelFamily | null {
  const id = model.toLowerCase()
  return MODEL_FAMILIES.find(({ pattern }) => pattern.test(id)) ?? null
}

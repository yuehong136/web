import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildProviderFormCandidate } from '../provider-form-candidate'
import {
  buildConnectionCandidate,
  buildInstancePayload,
} from '../instance-payload'
import {
  changeProviderDraft,
  createProviderDraft,
  isLocalProvider,
} from '../provider-form-schema'

test('provider families keep one normalized candidate, zero limits and credential envelopes', () => {
  const cases = [
    [
      'Tencent Cloud',
      { modelName: '16k_zh', tencentCloudSid: 'id', tencentCloudSk: 'secret' },
      { TencentCloud_sid: 'id', TencentCloud_sk: 'secret' },
      ['speech2text'],
    ],
    [
      'Fish Audio',
      { modelName: 's1', fishAudioAk: 'key', fishAudioRefId: 'voice-id' },
      { fish_audio_ak: 'key', fish_audio_refid: 'voice-id' },
      ['tts'],
    ],
    [
      'Google Cloud',
      {
        modelName: 'gemini',
        googleProjectId: 'project',
        googleRegion: 'region',
        googleServiceAccountKey: '{"private_key":"synthetic"}',
      },
      {
        google_project_id: 'project',
        google_region: 'region',
        google_service_account_key: '{"private_key":"synthetic"}',
      },
      ['chat'],
    ],
    [
      'Azure-OpenAI',
      {
        modelName: 'deployment',
        baseUrl: 'https://azure.example',
        apiKey: 'key',
        modelType: 'chat',
        vision: true,
      },
      { api_key: 'key', api_version: '2024-10-21' },
      ['chat', 'image2text'],
    ],
    [
      'VolcEngine',
      { modelName: 'model', endpointId: 'endpoint', apiKey: 'key' },
      { endpoint_id: 'endpoint', api_key: 'key' },
      ['chat'],
    ],
    [
      'Bedrock',
      {
        modelName: 'model',
        bedrockRegion: 'us-east-1',
        bedrockAuthMode: 'iam_role',
        awsRoleArn: 'arn:fixture',
      },
      {
        auth_mode: 'iam_role',
        bedrock_region: 'us-east-1',
        aws_role_arn: 'arn:fixture',
      },
      ['chat'],
    ],
    [
      'MinerU',
      {
        modelName: 'pipeline',
        mineruApiServer: 'http://127.0.0.1:9987',
        mineruDeleteOutput: false,
      },
      {
        mineru_apiserver: 'http://127.0.0.1:9987',
        mineru_backend: 'pipeline',
        mineru_delete_output: '0',
      },
      ['ocr'],
    ],
    [
      'PaddleOCR',
      {
        modelName: 'ocr',
        paddleocrApiUrl: 'https://paddle.example/ocr',
        paddleocrAlgorithm: 'PP-OCRv5',
      },
      {
        paddleocr_api_url: 'https://paddle.example/ocr',
        paddleocr_algorithm: 'PP-OCRv5',
      },
      ['ocr'],
    ],
    [
      'OpenDataLoader',
      { modelName: 'ocr', opendataloaderApiServer: 'http://127.0.0.1:9383' },
      {
        opendataloader_apiserver: 'http://127.0.0.1:9383',
        opendataloader_timeout: '600',
      },
      ['ocr'],
    ],
  ] as const
  for (const [provider, values, credential, types] of cases) {
    const draft = { ...createProviderDraft(provider), ...values, maxTokens: 0 }
    const result = buildProviderFormCandidate(
      provider,
      draft,
      isLocalProvider(provider),
      true,
    )
    assert.ok(result.ok, provider)
    const candidate = buildConnectionCandidate(
      provider,
      result.apiKey,
      result.baseUrl,
      result.fields,
      '',
    )
    assert.deepEqual(JSON.parse(candidate.api_key), credential, provider)
    assert.deepEqual(candidate.custom_model?.model_types, types, provider)
    assert.equal(
      candidate.custom_model?.max_tokens,
      provider === 'Tencent Cloud' ? 16000 : 0,
    )
    assert.deepEqual(candidate.model_ids, [])
  }
})

test('manual compatible multi-capability models retain zero, tools, names and provider order', () => {
  const draft = {
    ...createProviderDraft('OpenRouter'),
    modelName: ' custom/name ',
    modelType: 'chat,image2text',
    maxTokens: 0,
    isTools: true,
    apiKey: ' key ',
    providerOrder: 'provider-a,provider-b',
  }
  const result = buildProviderFormCandidate('OpenRouter', draft, true, true)
  assert.ok(result.ok)
  const candidate = buildConnectionCandidate(
    'OpenRouter',
    result.apiKey,
    result.baseUrl,
    result.fields,
    '',
  )
  assert.deepEqual(JSON.parse(candidate.api_key), {
    api_key: 'key',
    provider_order: 'provider-a,provider-b',
  })
  assert.deepEqual(candidate.custom_model, {
    model_name: 'custom/name',
    model_types: ['chat', 'image2text'],
    max_tokens: 0,
    is_tools: true,
  })
})

test('changing mode clears hidden credentials and excludes inactive fields', () => {
  let draft = {
    ...createProviderDraft('Bedrock'),
    bedrockAk: 'old',
    bedrockSk: 'old-secret',
    awsRoleArn: 'old-role',
  }
  draft = changeProviderDraft(draft, 'bedrockAuthMode', 'assume_role')
  assert.equal(draft.bedrockAk, '')
  assert.equal(draft.bedrockSk, '')
  assert.equal(draft.awsRoleArn, '')
  const spark = changeProviderDraft(
    {
      ...createProviderDraft('XunFei Spark'),
      modelType: 'tts',
      sparkAppId: 'old',
      sparkApiSecret: 'old',
      sparkApiKey: 'old',
    },
    'modelType',
    'chat',
  )
  assert.equal(spark.sparkAppId + spark.sparkApiSecret + spark.sparkApiKey, '')
  const mineru = changeProviderDraft(
    {
      ...createProviderDraft('MinerU'),
      mineruBackend: 'vlm-http-client',
      mineruServerUrl: 'https://old.example',
    },
    'mineruBackend',
    'pipeline',
  )
  assert.equal(mineru.mineruServerUrl, '')
})

test('invalid and incomplete fields never become candidates; valid defaults preserve explicit zero', () => {
  for (const provider of [
    'Tencent Cloud',
    'XunFei Spark',
    'Fish Audio',
    'Google Cloud',
    'VolcEngine',
    'Bedrock',
    'MinerU',
    'PaddleOCR',
    'OpenDataLoader',
    'Ollama',
    'OpenAI',
  ])
    assert.equal(
      buildProviderFormCandidate(
        provider,
        createProviderDraft(provider),
        isLocalProvider(provider),
        true,
      ).ok,
      false,
      provider,
    )
  const draft = { ...createProviderDraft('Ollama'), modelName: 'model' }
  for (const maxTokens of [NaN, Infinity, -1, 1.5])
    assert.equal(
      buildProviderFormCandidate('Ollama', { ...draft, maxTokens }, true, true)
        .ok,
      false,
    )
  assert.equal(
    createProviderDraft('Ollama', {
      name: 'model',
      type: 'chat',
      used_token: 0,
      max_tokens: 0,
    }).maxTokens,
    0,
  )
  assert.equal(
    buildProviderFormCandidate('Ollama', { ...draft, maxTokens: 0 }, true, true)
      .ok,
    true,
  )
  assert.equal(
    buildProviderFormCandidate(
      'Ollama',
      { ...draft, modelType: '' },
      true,
      true,
    ).ok,
    false,
  )
})

test('special cloud models register all selected capabilities in one atomic candidate', () => {
  for (const provider of ['Google Cloud', 'VolcEngine']) {
    const draft = {
      ...createProviderDraft(provider),
      modelName: 'multi',
      modelType: 'chat,image2text',
      maxTokens: 0,
      googleProjectId: 'project',
      googleRegion: 'region',
      googleServiceAccountKey: 'synthetic',
      endpointId: 'endpoint',
      apiKey: 'synthetic',
    }
    const result = buildProviderFormCandidate(provider, draft, false, true)
    assert.ok(result.ok)
    assert.deepEqual(
      buildConnectionCandidate(
        provider,
        result.apiKey,
        result.baseUrl,
        result.fields,
        '',
      ).custom_model?.model_types,
      ['chat', 'image2text'],
    )
  }
  const spark = {
    ...createProviderDraft('XunFei Spark'),
    modelName: 'multi',
    modelType: 'chat,tts',
    apiKey: 'synthetic',
    sparkAppId: 'app',
    sparkApiSecret: 'secret',
    sparkApiKey: 'key',
  }
  const result = buildProviderFormCandidate('XunFei Spark', spark, false, true)
  assert.ok(result.ok)
  assert.equal(result.fields.spark_app_id, 'app')
  assert.equal(
    changeProviderDraft(spark, 'modelType', 'tts,chat').sparkApiKey,
    'key',
  )
})

test('Seedance uses the raw Ark key without a chat endpoint', () => {
  const provider = 'VolcEngine'
  for (const endpointId of ['', 'stale-chat-endpoint']) {
    const draft = {
      ...createProviderDraft(provider),
      modelName: 'doubao-seedance-2-5-260628',
      modelType: 'video_generation',
      apiKey: 'synthetic',
      endpointId,
    }
    const result = buildProviderFormCandidate(provider, draft, false, true)
    assert.ok(result.ok)
    const candidate = buildConnectionCandidate(
      provider,
      result.apiKey,
      result.baseUrl,
      result.fields,
      '',
    )
    assert.equal(candidate.api_key, 'synthetic')
    assert.deepEqual(candidate.custom_model?.model_types, ['video_generation'])
  }
})

test('Vertex keeps the private envelope identical for verification and saving', () => {
  for (const [modelName, input, expected] of [
    ['gemini-2.5-flash', ' Eu ', 'eu'],
    ['gemini-2.5-flash', 'uS', 'us'],
    ['gemini-2.5-flash', 'us-central1', 'us-central1'],
    ['gemini-2.5-flash', 'global', 'global'],
    ['claude-model', 'EU', 'EU'],
  ]) {
    const account = JSON.stringify({ type: 'service_account', label: '测试' })
    const result = buildProviderFormCandidate(
      'Google Cloud',
      {
        ...createProviderDraft('Google Cloud'),
        modelName,
        modelType: 'chat,image2text',
        googleProjectId: ' project ',
        googleRegion: input,
        googleServiceAccountKey: account,
        apiKey: 'unrelated',
        baseUrl: 'https://unrelated.invalid',
      },
      false,
      true,
    )
    assert.ok(result.ok)
    const args = [result.apiKey, result.baseUrl, result.fields, ''] as const
    const probe = buildConnectionCandidate('Google Cloud', ...args)
    const { instance } = buildInstancePayload('Google Cloud', 'vertex', ...args)
    assert.deepEqual(instance, { ...probe, instance_name: 'vertex' })
    assert.equal(instance.region, expected)
    assert.equal(instance.base_url, '')
    assert.deepEqual(JSON.parse(instance.api_key), {
      google_project_id: 'project',
      google_region: expected,
      google_service_account_key: account,
    })
    assert.deepEqual(instance.custom_model?.model_types, ['chat', 'image2text'])
  }
})

test('SoMark validates hosted access and keeps model options out of the shared key', () => {
  const draft = createProviderDraft('SoMark')
  draft.modelName = ' scanner '
  assert.equal(draft.baseUrl, 'https://somark.cn/api/v1')
  const collect = () =>
    buildProviderFormCandidate('SoMark', draft, false, false)
  for (const address of [
    'https://somark.cn/api/v1',
    'https://api.somark.ai/v1',
    'https://private.invalid/?key=example',
    'http://user:password@private.invalid',
    'file:///tmp/',
  ]) {
    draft.baseUrl = address
    assert.equal(collect().ok, false)
  }
  draft.baseUrl = 'http://private.invalid/parse'
  const local = collect()
  assert.ok(local.ok)
  assert.equal(local.apiKey, '')
  assert.equal(Object.hasOwn(local.fields, 'api_key'), false)
  draft.baseUrl = 'https://somark.cn/api/v1'
  draft.apiKey = ' synthetic '
  draft.somark.somark_enable_table_cross_page = true
  draft.somark = { ...draft.somark, somark_table_format: 'markdown' }
  const result = collect()
  assert.ok(result.ok)
  const { apiKey, baseUrl, fields } = result
  const request = buildConnectionCandidate(
    'SoMark',
    apiKey,
    baseUrl,
    fields,
    '',
  )
  const { instance } = buildInstancePayload(
    'SoMark',
    'office',
    apiKey,
    baseUrl,
    fields,
    '',
  )
  assert.deepEqual(instance, { instance_name: 'office', ...request })
  assert.deepEqual(request.custom_model, {
    model_name: 'scanner',
    extra: { ...draft.somark, somark_cs_format: 'image' },
    model_types: ['ocr'],
    max_tokens: 0,
    is_tools: false,
  })
  assert.equal(request.base_url, draft.baseUrl)
  assert.equal(request.api_key, 'synthetic')
  assert.throws(
    () =>
      buildConnectionCandidate(
        'SoMark',
        '{"somark_api_key":"old"}',
        baseUrl,
        fields,
        '',
      ),
    /raw-credential-required/,
  )
  assert.deepEqual(request.custom_model?.extra, {
    somark_image_format: 'url',
    somark_formula_format: 'latex',
    somark_table_format: 'markdown',
    somark_cs_format: 'image',
    somark_enable_text_cross_page: false,
    somark_enable_table_cross_page: true,
    somark_enable_title_level_recognition: false,
    somark_enable_inline_image: false,
    somark_enable_table_image: true,
    somark_enable_image_understanding: true,
    somark_keep_header_footer: false,
  })
})

test('Kling sends one API key to the Beijing catalog without a chat declaration', () => {
  const draft = createProviderDraft('Kling')
  draft.apiKey = '  synthetic  '
  const result = buildProviderFormCandidate('Kling', draft, false, false)
  assert.ok(result.ok)
  const { instance } = buildInstancePayload(
    'Kling',
    'Beijing',
    result.apiKey,
    result.baseUrl,
    result.fields,
    '',
  )
  assert.deepEqual(instance, {
    instance_name: 'Beijing',
    api_key: 'synthetic',
    base_url: 'https://api-beijing.klingai.com',
    region: '',
  })
})

test('Bedrock accepts rerank and vision registrations with the same role in both requests', () => {
  for (const modelType of ['rerank', 'image2text']) {
    const modelName =
      modelType === 'rerank' ? 'amazon.rerank-v1:0' : 'amazon.nova-pro-v1:0'
    const form = buildProviderFormCandidate(
      'Bedrock',
      {
        ...createProviderDraft('Bedrock'),
        modelName,
        modelType,
        maxTokens: 8192,
        bedrockRegion: 'eu-west-1',
        bedrockAuthMode: 'iam_role',
        awsRoleArn: 'arn:fixture',
      },
      false,
      true,
    )
    assert.ok(form.ok)
    const candidate = buildConnectionCandidate(
      'Bedrock',
      form.apiKey,
      form.baseUrl,
      form.fields,
      '',
    )
    assert.deepEqual(JSON.parse(candidate.api_key), {
      auth_mode: 'iam_role',
      bedrock_region: 'eu-west-1',
      aws_role_arn: 'arn:fixture',
    })
    assert.deepEqual(candidate.model_ids, [])
    assert.deepEqual(candidate.custom_model?.model_types, [modelType])
    assert.equal(candidate.custom_model?.model_name, modelName)
    const payload = buildInstancePayload(
      'Bedrock',
      'ranked',
      form.apiKey,
      form.baseUrl,
      form.fields,
      '',
    )
    assert.deepEqual(payload.instance.custom_model, candidate.custom_model)
    assert.equal(payload.instance.api_key, candidate.api_key)
  }
})

test('OCR presets seed new drafts only and keep saved names and private addresses', () => {
  for (const provider of ['MinerU', 'OpenDataLoader', 'SoMark']) {
    assert.equal(createProviderDraft(provider).modelName, provider + '-model')
    const restored = createProviderDraft(provider, {
      name: 'stored',
      type: 'ocr',
      used_token: 0,
      base_url: 'https://somark.tech/api/v1',
    })
    assert.equal(restored.modelName, 'stored')
    assert.equal(restored.baseUrl, 'https://somark.tech/api/v1')
  }
})

test('only wraps a credential when its optional provider field is populated', () => {
  for (const [provider, field, wire, setting] of [
    ['MiniMax', 'groupId', 'group_id', '101'],
    ['OpenRouter', 'providerOrder', 'provider_order', 'alpha,beta'],
    ['Azure-OpenAI', 'azureApiVersion', 'api_version', '2025-01-01-preview'],
  ] as const) {
    for (const value of ['  ', setting]) {
      const draft = {
        ...createProviderDraft(provider),
        apiKey: 'fixture',
        baseUrl: 'https://example.test/v1',
        modelName: 'example',
        modelType: 'chat',
        [field]: value,
      }
      const result = buildProviderFormCandidate(
        provider,
        draft,
        isLocalProvider(provider),
        true,
      )
      assert.ok(result.ok, provider)
      const input = buildConnectionCandidate(
        provider,
        result.apiKey,
        result.baseUrl,
        result.fields,
        '',
      )
      if (value.trim())
        assert.deepEqual(JSON.parse(input.api_key), {
          api_key: 'fixture',
          [wire]: setting,
        })
      else assert.equal(input.api_key, 'fixture')
      assert.equal(
        buildInstancePayload(
          provider,
          'demo',
          result.apiKey,
          result.baseUrl,
          result.fields,
          '',
        ).instance.api_key,
        input.api_key,
      )
    }
  }
})

test('base_url is the only form address and never becomes credential data', () => {
  const saved = {
    type: 'chat' as const,
    name: 'local-chat',
    used_token: 0,
    base_url: 'https://saved.example/v1',
  }
  assert.equal(createProviderDraft('Ollama', saved).baseUrl, saved.base_url)
  assert.equal(
    createProviderDraft('Ollama', { ...saved, base_url: '' }).baseUrl,
    '',
  )
  const fields = {
    base_url: ' https://form.example/v1 ',
    api_base: 'https://stale.example',
  }
  for (const [explicit, expected] of [
    [undefined, 'https://form.example/v1'],
    ['', ''],
    [' https://new.example/ ', 'https://new.example/'],
  ] as const) {
    const candidate = buildConnectionCandidate(
      'Ollama',
      'synthetic',
      explicit,
      fields,
      '',
    )
    const { instance } = buildInstancePayload(
      'Ollama',
      'new',
      'synthetic',
      explicit,
      fields,
      '',
    )
    assert.deepEqual(candidate, {
      api_key: 'synthetic',
      base_url: expected,
      region: '',
    })
    assert.deepEqual(instance, { ...candidate, instance_name: 'new' })
  }
  const stale = buildConnectionCandidate(
    'Ollama',
    'synthetic',
    undefined,
    { api_base: fields.api_base },
    '',
  )
  assert.equal(stale.base_url, '')
  assert.equal(stale.api_key, 'synthetic')
})

test('OpenRouter embedding candidates preserve the routing order without tools or dimensions', () => {
  const provider = 'OpenRouter'
  const result = buildProviderFormCandidate(
    provider,
    {
      ...createProviderDraft(provider),
      apiKey: ' token ',
      providerOrder: 'provider-a,provider-b',
      modelName: ' vendor/encoder ',
      modelType: 'embedding',
      maxTokens: 8191,
      isTools: false,
    },
    true,
    true,
  )
  assert.ok(result.ok)
  const candidate = buildConnectionCandidate(
    provider,
    result.apiKey,
    result.baseUrl,
    result.fields,
    '',
  )
  assert.deepEqual(JSON.parse(candidate.api_key), {
    api_key: 'token',
    provider_order: 'provider-a,provider-b',
  })
  assert.deepEqual(candidate.custom_model, {
    model_name: 'vendor/encoder',
    model_types: ['embedding'],
    max_tokens: 8191,
    is_tools: false,
  })
  assert.deepEqual(candidate.model_ids, [])
})

test('tool-capable providers send only the chosen credential, region and base URL', () => {
  for (const [provider, region] of [
    ['HuaweiCloud', 'ap-southeast-1'],
    ['Qiniu', ''],
    ['Jina', ''],
    ['SILICONFLOW', 'intl'],
    ['Tongyi-Qianwen', 'cn'],
  ] as const) {
    const candidate = buildConnectionCandidate(
      provider,
      'fixture',
      'https://owned.invalid',
      {},
      region,
    )
    assert.deepEqual(candidate, {
      api_key: 'fixture',
      base_url: 'https://owned.invalid',
      region,
    })
    assert.equal(
      buildConnectionCandidate(provider, 'fixture', '', {}, region).region,
      region,
    )
  }
})

test('Mistral keeps an optional speech voice on one connection and leaves a plain text key intact', () => {
  const build = (provider: string, mistralVoiceId: string) => {
    const draft = {
      ...createProviderDraft(provider),
      apiKey: 'local-credential',
      mistralVoiceId,
      baseUrl: 'https://private.example/v1',
    }
    const result = buildProviderFormCandidate(provider, draft, false, true)
    assert.ok(result.ok)
    return buildConnectionCandidate(
      provider,
      result.apiKey,
      result.baseUrl,
      result.fields,
      '',
    )
  }
  const speech = build('Mistral', '  voice-one ')
  assert.deepEqual(JSON.parse(speech.api_key), {
    api_key: 'local-credential',
    voice_id: 'voice-one',
  })
  assert.equal(speech.base_url, 'https://private.example/v1')
  assert.equal(build('Mistral', '  ').api_key, 'local-credential')
  assert.equal(build('OpenAI', 'voice-one').api_key, 'local-credential')
})

test('one Azure model probe reads the current deployment, version and key without mutating the earlier receipt', () => {
  const draft = {
    ...createProviderDraft('Azure-OpenAI'),
    modelName: 'first',
    baseUrl: 'https://azure.invalid',
    apiKey: 'fixture-one',
    modelType: 'chat',
    vision: true,
  }
  const probe = () => {
    const result = buildProviderFormCandidate(
      'Azure-OpenAI',
      draft,
      false,
      true,
    )
    assert.ok(result.ok)
    const fields = [result.apiKey, result.baseUrl, result.fields, ''] as const
    const candidate = buildConnectionCandidate('Azure-OpenAI', ...fields)
    assert.deepEqual(
      buildInstancePayload('Azure-OpenAI', 'azure', ...fields).instance,
      { ...candidate, instance_name: 'azure' },
    )
    return candidate
  }
  const before = probe()
  draft.azureApiVersion = '2024-02-01'
  assert.equal(JSON.parse(probe().api_key).api_version, '2024-02-01')
  draft.modelName = 'second'
  draft.apiKey = 'fixture-two'
  draft.azureApiVersion = '2025-01-01-preview'
  const after = probe()
  assert.deepEqual(JSON.parse(before.api_key), {
    api_key: 'fixture-one',
    api_version: '2024-10-21',
  })
  assert.deepEqual(JSON.parse(after.api_key), {
    api_key: 'fixture-two',
    api_version: '2025-01-01-preview',
  })
  assert.equal(before.custom_model?.model_name, 'first')
  assert.equal(after.custom_model?.model_name, 'second')
  assert.deepEqual(after.custom_model?.model_types, ['chat', 'image2text'])
  assert.deepEqual(after.model_ids, [])
})

test('Spark binds a direct MaaS ID and only carries speech settings for a selected voice capability', () => {
  const provider = 'XunFei Spark'
  const draft = { ...createProviderDraft(provider), apiKey: ' synthetic ' }
  const form = buildProviderFormCandidate(provider, draft, false, true)
  assert.ok(form.ok)
  const candidate = buildConnectionCandidate(
    provider,
    form.apiKey,
    form.baseUrl,
    form.fields,
    '',
  )
  assert.equal(candidate.api_key, 'synthetic')
  assert.equal(candidate.base_url, 'https://maas-api.cn-huabei-1.xf-yun.com/v2')
  assert.deepEqual(candidate.custom_model, {
    model_name: 'spark-x2.5-1.7b',
    model_types: ['chat'],
    max_tokens: 128000,
    is_tools: true,
  })
  assert.equal(
    buildProviderFormCandidate(
      provider,
      { ...draft, apiKey: '{"spark_api_password":"private"}' },
      false,
      true,
    ).ok,
    false,
  )
  const voice = {
    ...draft,
    modelType: 'chat,tts',
    sparkAppId: 'voice',
    sparkApiSecret: 'secret',
    sparkApiKey: 'key',
  }
  const both = buildProviderFormCandidate(provider, voice, false, true)
  assert.ok(both.ok)
  assert.deepEqual(
    JSON.parse(
      buildConnectionCandidate(
        provider,
        both.apiKey,
        both.baseUrl,
        both.fields,
        '',
      ).api_key,
    ),
    {
      spark_api_password: 'synthetic',
      spark_app_id: 'voice',
      spark_api_secret: 'secret',
      spark_api_key: 'key',
    },
  )
  const chat = buildProviderFormCandidate(
    provider,
    changeProviderDraft(voice, 'modelType', 'chat'),
    false,
    true,
  )
  assert.deepEqual(chat, form)
})

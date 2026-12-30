import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiClient } from '@/api/client'
import { queryClient } from '@/lib/query-client'
import { useAuthStore } from '@/stores/auth'
import type { UserInfo } from '@/types/api'
import { setProductLanguage } from '@/locales/i18n'
import {
  evictDocumentImage,
  getDocumentImageEpoch,
} from '@/lib/document-image-resources'
import { DocumentImage, DocumentImagePreviewProvider } from '../document-image'
import { AnswerFigures } from '@/components/chat/answer-figures'
import { CitationMarks } from '@/components/chat/chat-workspace-context'
import { ExploreMessageAttachments } from '@/pages/explore/components/message-attachments'
import { MarkdownArtifactImage } from '@/components/chat/MarkdownArtifact'
import { ChunkImagePreviewModal } from '@/pages/knowledge/document-chunks/components/chunk-image-preview-modal'
import { ChunkEditImageSection } from '@/pages/knowledge/document-chunks/components/chunk-edit-image-section'
import SearchSummaryCard from '@/pages/search/detail/components/search-summary-card'
import { ShareMessageList } from '@/pages/agent/share/share-message-list'
import { DocumentImageAccess } from '@/hooks/use-document-image'
import {
  clearEmbedJwt,
  installApiClientPatch,
  setEmbedJwt,
  __resetApiClientPatchForTests,
} from '@/pages/agent/embed/apiclient-embed-patch'
import { AgentRuntimeStatus } from '@/pages/agent/features/runtime-workbench/types'
import { createRuntimeRows } from '@/pages/agent/features/runtime-workbench/runtime-transcript'
import { prepareAnswer } from '@/utils/message-utils'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import type { ChunkData } from '@/pages/knowledge/document-chunks/types'
import type { UploadedFileInfo } from '@/config/chat'
import type { ComponentProps } from '@ant-design/x-markdown'

// Mermaid is unrelated to image ownership; its Node-only Prism import cannot resolve.
vi.mock('@/components/chat/mermaid-diagram', () => ({
  MermaidDiagram: () => null,
}))
vi.mock('@/components/chat/CodeBlock', () => ({ CodeBlock: () => null }))

const KB = 'a'.repeat(32)
const FILE = 'b'.repeat(32)
const ID = `${KB}-folder/picture 10%.png`
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
const response = (status = 200, code = 0) =>
  status === 200
    ? new Response(PNG, { headers: { 'Content-Type': 'image/png' } })
    : new Response(
        JSON.stringify({ code, message: 'PRIVATE KEY OWNER', data: null }),
        { status, headers: { 'Content-Type': 'application/json' } },
      )
const chunk: ReferenceChunk = {
  id: 'chunk',
  content: 'body',
  dataset_id: KB,
  document_id: FILE,
  document_name: 'image',
  image_id: ID,
  doc_type_kwd: 'image',
}
function session(owner = 'owner-a', token = 'token-a') {
  apiClient.setAuthToken(token)
  useAuthStore.setState({
    user: { id: owner } as UserInfo,
    token,
    isAuthenticated: true,
  })
}

describe('actual image consumers and authenticated resource ownership', () => {
  let container: HTMLDivElement
  let root: Root
  let nextUrl: number
  const requests: { url: string; signal: AbortSignal }[] = []
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }))
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ close: vi.fn() })),
    )
    nextUrl = 0
    requests.length = 0
    URL.createObjectURL = vi.fn(() => `blob:owned-${++nextUrl}`)
    URL.revokeObjectURL = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, config) => {
        requests.push({ url: String(url), signal: config.signal })
        return response()
      }),
    )
    queryClient.clear()
    session()
    await setProductLanguage('en-US')
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false })
    apiClient.setAuthToken(null)
    queryClient.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  async function render(content: React.ReactNode) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          {content}
        </QueryClientProvider>,
      )
      await new Promise((resolve) => setTimeout(resolve, 25))
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 25)))
  }
  async function openPreview(target: HTMLElement) {
    await act(async () => target.click())
    // The fullscreen viewer loads on demand when the first blob is ready.
    await act(() => vi.dynamicImportSettled())
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).not.toBeNull()
  }
  const image = (id = ID) => (
    <DocumentImage
      source={{ kind: 'dataset', imageId: id }}
      alt="owned image"
    />
  )

  it('two consumers share one fetched blob; unmount releases only the last lease', async () => {
    await render(
      <>
        {image()}
        {image()}
      </>,
    )
    expect(requests).toHaveLength(1)
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect([...container.querySelectorAll('img')].map((x) => x.src)).toEqual([
      'blob:owned-1',
      'blob:owned-1',
    ])
    await render(image())
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    await render(null)
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:owned-1')
  })
  it('source change hides/revokes old image and consumes the new URL', async () => {
    await render(image())
    await render(image(`${KB}-second.png`))
    expect(requests).toHaveLength(2)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:owned-1')
    expect(container.querySelector('img')?.src).toBe('blob:owned-2')
  })
  it('owner/token switch closes fullscreen and never carries the old blob into new queries', async () => {
    await render(
      <DocumentImagePreviewProvider resetKey={ID}>
        <DocumentImage
          source={{ kind: 'dataset', imageId: ID }}
          alt="preview"
          preview
        />
      </DocumentImagePreviewProvider>,
    )
    await openPreview(container.querySelector<HTMLButtonElement>('button')!)
    await act(async () => session('owner-b', 'token-b'))
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).toBeNull()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:owned-1')
    expect(container.querySelector('img')?.src).not.toBe('blob:owned-1')
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain('token-')
  })
  it('source switch aborts the actual old request; a late response cannot create its blob', async () => {
    let finish!: (r: Response) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, config) => {
        requests.push({ url: String(url), signal: config.signal })
        if (String(url).includes('picture'))
          return new Promise<Response>((resolve) => {
            finish = resolve
          })
        return response()
      }),
    )
    await render(image())
    await render(image(`${KB}-second.png`))
    expect(requests[0].signal.aborted).toBe(true)
    await act(async () => {
      finish(response())
      await new Promise((resolve) => setTimeout(resolve, 25))
    })
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(container.querySelector('img')?.src).toBe('blob:owned-1')
  })
  it('logout aborts a pending fetch, renders safe auth feedback, and ignores late resolution', async () => {
    let finish!: (r: Response) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, config) => {
        requests.push({ url: String(url), signal: config.signal })
        return new Promise<Response>((resolve) => {
          finish = resolve
        })
      }),
    )
    await render(image())
    await act(async () =>
      useAuthStore.setState({
        user: null,
        token: null,
        isAuthenticated: false,
      }),
    )
    expect(requests[0].signal.aborted).toBe(true)
    await act(async () => {
      finish(response())
      await new Promise((resolve) => setTimeout(resolve, 25))
    })
    expect(container.querySelector('img')).toBeNull()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(container.textContent).toContain('Sign in')
  })
  it.each([
    [404, 102],
    [415, 102],
    [500, 500],
  ])(
    'HTTP%s has fixed bilingual error, no blob, and explicit successful retry',
    async (status, code) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => response(status, code)),
      )
      await render(image())
      expect(URL.createObjectURL).not.toHaveBeenCalled()
      expect(container.textContent).not.toContain('PRIVATE')
      expect(container.querySelector('button')?.textContent).toBe('Retry image')
      await act(async () => setProductLanguage('zh-CN'))
      expect(container.textContent).toContain(
        status === 415 ? '图片数据无效' : '图片暂不可用',
      )
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => response()),
      )
      await act(async () =>
        container.querySelector<HTMLButtonElement>('button')!.click(),
      )
      await render(image())
      expect(container.querySelector('img')?.src).toBe('blob:owned-1')
    },
  )
  it('answer figures consume doc_type_kwd and keyed reference positions, once per picture', async () => {
    const references = [{ ...chunk, reference_index: 3 }]
    const { figures, furtherFigures } = prepareAnswer(
      'answer[ID:3][ID:3] again[ID:3]',
      references,
    )
    expect(furtherFigures).toEqual([])
    const answer = (
      <AnswerFigures
        chunks={figures[0]}
        references={references}
        onOpen={() => {}}
      />
    )
    await render(answer)
    expect(requests).toHaveLength(1)
    expect(container.querySelectorAll('img[src="blob:owned-1"]')).toHaveLength(
      1,
    )
    // Marked like the citation in the text, with the same number.
    expect(container.querySelector('figcaption')?.textContent).toBe('3image')
    expect(container.querySelector('img')?.alt).toBe('Citation 3: image')
    await render(<CitationMarks value="number">{answer}</CitationMarks>)
    expect(container.querySelector('figcaption')?.textContent).toBe(
      'Citation 3image',
    )
  })
  it('a picture opens the viewer and its caption opens the evidence', async () => {
    const onOpen = vi.fn()
    const figure = (
      <AnswerFigures chunks={[chunk]} references={[chunk]} onOpen={onOpen} />
    )
    await render(figure)
    await openPreview(container.querySelector<HTMLImageElement>('img')!)
    expect(onOpen).not.toHaveBeenCalled()
    await render(null)
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).toBeNull()
    await render(figure)
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label="View in panel · Citation 1: image"]',
        )!
        .click(),
    )
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(chunk)
    expect(document.querySelector('.PhotoView-Slider__Backdrop')).toBeNull()
  })
  it('actual Search summary renders canonical stream references while text with image_id stays text', async () => {
    const wire = { ...chunk, doc_type: 'table' }
    await render(
      <SearchSummaryCard
        messageId="search-result"
        summary="result[ID:0]"
        phase="completed"
        references={[wire]}
        onViewDetail={() => {}}
      />,
    )
    expect(container.querySelector('img[src="blob:owned-1"]')).not.toBeNull()
    const text = { ...chunk, doc_type_kwd: 'text' }
    await render(
      <SearchSummaryCard
        messageId="search-text"
        summary="result[ID:0]"
        phase="completed"
        references={[text]}
        onViewDetail={() => {}}
      />,
    )
    expect(container.textContent).toContain('result')
    expect(container.querySelector('img')).toBeNull()
  })
  it('uses the host JWT without a browser login and revokes the previous image when it changes', async () => {
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false })
    const client = apiClient as unknown as {
      getAuthToken: () => string | null
      clearAuthState: () => void
      notifyUnauthorized: () => void
    }
    const original = {
      getAuthToken: client.getAuthToken,
      clearAuthState: client.clearAuthState,
      notifyUnauthorized: client.notifyUnauthorized,
    }
    try {
      installApiClientPatch({ onAuthExpired: vi.fn() })
      setEmbedJwt('host-a')
      await render(
        <DocumentImageAccess.Provider value="host">
          <DocumentImage source={{ kind: 'runtime', fileId: FILE }} alt="art" />
        </DocumentImageAccess.Provider>,
      )
      const authorization = (i: number) =>
        new Headers(vi.mocked(fetch).mock.calls[i][1]?.headers).get(
          'Authorization',
        )
      expect(authorization(0)).toBe('Bearer host-a')
      expect(container.querySelector('img')?.src).toBe('blob:owned-1')
      await act(async () => setEmbedJwt('host-b'))
      await act(async () => new Promise((resolve) => setTimeout(resolve, 25)))
      expect(authorization(1)).toBe('Bearer host-b')
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:owned-1')
      expect(container.querySelector('img')?.src).toBe('blob:owned-2')
      await render(null)
      clearEmbedJwt()
      // Installing the iframe client must also suppress its localStorage fallback.
      expect(client.getAuthToken()).toBeNull()
      expect(useAuthStore.getState().isAuthenticated).toBe(false)
    } finally {
      Object.assign(client, original)
      __resetApiClientPatchForTests()
    }
  })
  it('public Agent transcript cannot reuse a signed-in image lease', async () => {
    await render(
      <>
        {image()}
        <ShareMessageList
          canvasId="shared-agent"
          sessionId="session-one"
          betaToken="share-token"
          rows={createRuntimeRows([
            {
              id: 'answer',
              role: 'assistant',
              content: 'See [ID:0].',
              reference: { chunks: [chunk] },
            },
          ])}
          status={AgentRuntimeStatus.SUCCESS}
          onSubmitAwaitingInputs={() => {}}
        />
      </>,
    )
    expect(requests).toHaveLength(2)
    expect(requests[0].url).toBe(requests[1].url)
    expect(
      vi
        .mocked(fetch)
        .mock.calls.map(([, init]) =>
          new Headers(init?.headers).get('Authorization'),
        )
        .sort(),
    ).toEqual(['Bearer share-token', 'Bearer token-a'])
    const keys = queryClient
      .getQueryCache()
      .getAll()
      .map((q) => q.queryKey)
    expect(JSON.stringify(keys)).not.toContain('share-token')
    for (const url of ['blob:owned-1', 'blob:owned-2'])
      expect(container.querySelectorAll(`img[src="${url}"]`)).toHaveLength(1)
  })
  it.each([
    [
      `/api/v1/documents/runtime/${FILE}/image`,
      `/api/v1/agentbots/shared-agent/sessions/session-one/images/${FILE}`,
    ],
    [
      `/api/v1/documents/images/${encodeURIComponent(ID)}`,
      `/api/v1/documents/images/${encodeURIComponent(ID)}`,
    ],
  ])(
    'public Agent transcript reads %s with the share token alone',
    async (link, target) => {
      const shared = (sessionId: string | null) => (
        <ShareMessageList
          canvasId="shared-agent"
          sessionId={sessionId}
          betaToken="share-token"
          rows={createRuntimeRows([
            {
              id: 'answer',
              role: 'assistant',
              content: `Here it is.\n\n![image-1.png](${link})`,
            },
          ])}
          status={AgentRuntimeStatus.SUCCESS}
          onSubmitAwaitingInputs={() => {}}
        />
      )
      // Until the run has told the page its session, there is nothing to read the image by.
      await render(shared(null))
      expect(requests).toHaveLength(0)
      expect(container.textContent).toContain('Image is unavailable.')
      await render(shared('session-one'))
      expect(requests).toHaveLength(1)
      expect(new URL(requests[0].url).pathname).toBe(target)
      // The viewer's own account, signed in to this browser, is not what the image is read with.
      expect(
        new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers).get(
          'Authorization',
        ),
      ).toBe('Bearer share-token')
      expect(container.querySelector('img[src="blob:owned-1"]')).not.toBeNull()
      expect(container.textContent).not.toContain('Image is unavailable.')
    },
  )
  it.each([401, 403, 404])(
    'public Agent transcript shows an image refused with %i as unavailable and keeps the browser account signed in',
    async (status) => {
      vi.mocked(fetch).mockImplementation(async (url, config) => {
        requests.push({ url: String(url), signal: config!.signal! })
        return response(status, 102)
      })
      await render(
        <ShareMessageList
          canvasId="shared-agent"
          sessionId="session-one"
          betaToken="share-token"
          rows={createRuntimeRows([
            {
              id: 'answer',
              role: 'assistant',
              content: `![image-1.png](/api/v1/documents/runtime/${FILE}/image)`,
            },
          ])}
          status={AgentRuntimeStatus.SUCCESS}
          onSubmitAwaitingInputs={() => {}}
        />,
      )
      expect(requests).toHaveLength(1)
      expect(container.querySelector('img')).toBeNull()
      expect(container.textContent).toContain('Image is unavailable.')
      expect(container.textContent).not.toContain('PRIVATE')
      expect(container.textContent).not.toContain('Sign in')
      if (status !== 404)
        expect(container.textContent).not.toContain('Retry image')
      expect(useAuthStore.getState().isAuthenticated).toBe(true)
    },
  )
  it('keeps the loading height until an Explore attachment has intrinsic dimensions', async () => {
    const file: UploadedFileInfo = {
      id: FILE,
      name: 'chart.png',
      extension: 'png',
      mime_type: 'image/png',
      size: 12,
      created_at: 1,
    }
    const preview = <ExploreMessageAttachments files={[file]} />
    const download = Promise.withResolvers<Response>()
    vi.mocked(fetch).mockReturnValueOnce(download.promise)
    await render(preview)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('.min-h-16')).not.toBeNull()

    download.resolve(response())
    await render(preview)
    const image = container.querySelector('img')
    expect(image?.naturalHeight).toBe(0)
    expect(image?.classList.contains('min-h-16')).toBe(true)
  })
  it('Explore historical attachment trusts only runtime file.id, never created_by or preview_url', async () => {
    const file = {
      id: FILE,
      name: 'history.png',
      mime_type: 'image/png',
      size: 12,
      created_by: 'forged-owner',
      preview_url: 'https://evil.test/private.png',
    } as UploadedFileInfo
    await render(<ExploreMessageAttachments files={[file]} />)
    expect(requests[0].url).toContain(`/api/v1/documents/runtime/${FILE}/image`)
    expect(requests[0].url).not.toContain('forged')
    expect(container.querySelector('img')?.src).toBe('blob:owned-1')
  })
  it.each([
    `/api/v1/documents/runtime/${FILE}/image`,
    `/api/v1/documents/images/${encodeURIComponent(ID)}`,
  ])(
    'a chat answer reads %s with the session and opens in the preview',
    async (link) => {
      await render(
        <MarkdownArtifactImage
          src={link}
          alt="image-1.png"
          domNode={{} as ComponentProps['domNode']}
          streamStatus="done"
        />,
      )
      expect(new URL(requests[0].url).pathname).toBe(link)
      expect(
        new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers).get(
          'Authorization',
        ),
      ).toBe('Bearer token-a')
      const shown = container.querySelector('img')
      expect(shown?.src).toBe('blob:owned-1')
      expect(shown?.closest('button')?.getAttribute('aria-label')).toBeTruthy()
    },
  )
  it('Escape dismisses a Markdown photo before it can close the host sheet', async () => {
    await render(
      <MarkdownArtifactImage
        src={`/api/v1/documents/images/${encodeURIComponent(ID)}`}
        alt="Figure 1"
        domNode={{} as ComponentProps['domNode']}
        streamStatus="done"
      />,
    )
    const button = container.querySelector('button')!
    await act(async () => button.click())
    const outer = vi.fn()
    document.addEventListener('keydown', outer)
    try {
      const escape = () =>
        button.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
          }),
        )
      await act(async () => {
        expect(escape()).toBe(false)
      })
      expect(outer).not.toHaveBeenCalled()
      expect(escape()).toBe(true)
      expect(outer).toHaveBeenCalledOnce()
    } finally {
      document.removeEventListener('keydown', outer)
    }
  })
  it('leaves other origins outside the document image transport', async () => {
    const src = `https://other.test/api/v1/documents/images/${encodeURIComponent(ID)}`
    await render(
      <MarkdownArtifactImage
        src={src}
        alt="External"
        domNode={{} as ComponentProps['domNode']}
        streamStatus="done"
      />,
    )
    expect(requests).toHaveLength(0)
    expect(container.querySelector('img')?.src).toBe(src)
  })
  it('edit existing image and fullscreen modal share a lease; controlled replacement File is preserved', async () => {
    const setFile = vi.fn()
    const selected = { img_id: ID, chunk_id: 'chunk' } as ChunkData
    await render(
      <>
        <ChunkEditImageSection
          selectedChunk={selected}
          editingImage={[]}
          onEditingImageChange={setFile}
          onPreviewImage={() => {}}
        />
        <ChunkImagePreviewModal previewImageId={ID} onClose={() => {}} />
      </>,
    )
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(document.querySelectorAll('img[src="blob:owned-1"]')).toHaveLength(2)
    const file = new File(['bytes'], 'replace.png', { type: 'image/png' })
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [file] })
    await act(async () =>
      input.dispatchEvent(new Event('change', { bubbles: true })),
    )
    expect(setFile.mock.calls[0][0][0]).toBe(file)
  })
  it.each(['owner switch', 'page hide'])(
    'new window retains its own blob after modal closes, clears opener/referrer, and closes on %s',
    async (reason) => {
      const popup = {
        opener: window,
        document: document.implementation.createHTMLDocument(),
        closed: false,
        close: vi.fn(),
      }
      vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
      await render(
        <ChunkImagePreviewModal previewImageId={ID} onClose={() => {}} />,
      )
      const open = [...document.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('new tab'),
      )!
      await act(async () => open.click())
      expect(popup.opener).toBeNull()
      expect(popup.document.querySelector('img')?.referrerPolicy).toBe(
        'no-referrer',
      )
      await render(null)
      expect(URL.revokeObjectURL).not.toHaveBeenCalled()
      await act(async () => {
        if (reason === 'owner switch') session('owner-b', 'token-b')
        else window.dispatchEvent(new Event('pagehide'))
      })
      expect(popup.close).toHaveBeenCalledTimes(1)
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:owned-1')
    },
  )
  it('unmount cancels actual pending fetch without error UI or a late object URL', async () => {
    let finish!: (r: Response) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, config) => {
        requests.push({ url: String(url), signal: config.signal })
        return new Promise<Response>((resolve) => {
          finish = resolve
        })
      }),
    )
    await render(image())
    await render(null)
    expect(requests[0].signal.aborted).toBe(true)
    await act(async () => {
      finish(response())
      await new Promise((resolve) => setTimeout(resolve, 25))
    })
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })
  it('replacement retires matching popup leases while unrelated images remain cached', async () => {
    const popup = {
      opener: window,
      document: document.implementation.createHTMLDocument(),
      closed: false,
      close: vi.fn(),
    }
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
    await render(
      <>
        {image(`${KB}-unrelated.png`)}
        <ChunkImagePreviewModal previewImageId={ID} onClose={() => {}} />
      </>,
    )
    const unrelatedUrl = container.querySelector('img')!.src
    const replacedUrl = document
      .querySelector('[role="dialog"] img')!
      .getAttribute('src')!
    const button = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('new tab'),
    )!
    await act(async () => button.click())
    await act(async () => evictDocumentImage(ID, getDocumentImageEpoch()))
    await render(
      <>
        {image(`${KB}-unrelated.png`)}
        <ChunkImagePreviewModal previewImageId={ID} onClose={() => {}} />
      </>,
    )
    expect(popup.close).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(replacedUrl)
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith(unrelatedUrl)
    expect(requests).toHaveLength(3)
    expect(container.querySelector('img')!.src).toBe(unrelatedUrl)
    expect(
      document.querySelector('[role="dialog"] img')!.getAttribute('src'),
    ).not.toBe(replacedUrl)
  })
  it('same-ID replacement never leaves a fullscreen preview using the revoked blob', async () => {
    const surface = (
      <DocumentImagePreviewProvider resetKey={ID}>
        <DocumentImage
          source={{ kind: 'dataset', imageId: ID }}
          alt="preview"
          preview
        />
      </DocumentImagePreviewProvider>
    )
    await render(surface)
    await openPreview(container.querySelector<HTMLButtonElement>('button')!)
    await act(async () => evictDocumentImage(ID, getDocumentImageEpoch()))
    await render(surface)
    expect(document.querySelector('img[src="blob:owned-1"]')).toBeNull()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:owned-1')
  })
  it('replacement closes a detached popup even after its query has been garbage collected', async () => {
    const popup = {
      opener: window,
      document: document.implementation.createHTMLDocument(),
      closed: false,
      close: vi.fn(),
    }
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window)
    await render(
      <ChunkImagePreviewModal previewImageId={ID} onClose={() => {}} />,
    )
    const button = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('new tab'),
    )!
    await act(async () => button.click())
    await render(null)
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
    await act(async () => evictDocumentImage(ID, getDocumentImageEpoch()))
    expect(popup.close).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:owned-1')
  })
  it('late eviction from an older authenticated owner cannot retire the current owner image', async () => {
    await render(image())
    const oldEpoch = getDocumentImageEpoch()
    await act(async () => session('owner-b', 'token-b'))
    await render(image())
    const currentUrl = container.querySelector('img')!.src
    const count = requests.length
    await act(async () => evictDocumentImage(ID, oldEpoch))
    expect(container.querySelector('img')!.src).toBe(currentUrl)
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith(currentUrl)
    expect(requests).toHaveLength(count)
  })
  it('blocked image window has safe feedback and preserves the current lease', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    await render(
      <ChunkImagePreviewModal previewImageId={ID} onClose={() => {}} />,
    )
    const button = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('new tab'),
    )!
    await act(async () => button.click())
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    expect(window.open).toHaveBeenCalledWith('', '_blank')
    expect(document.querySelector('img[src="blob:owned-1"]')).not.toBeNull()
  })
})

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import { APIError } from '@/api/client'
import type { DocumentImageSource } from '@/api/document-images'
import {
  useDocumentImage,
  useDocumentImageEpoch,
} from '@/hooks/use-document-image'
import { cn } from '@/lib/utils'

// PhotoSlider listens on window after the underlying dialog has handled Escape.
// While its portal is open, only dismiss the image and keep the current task.
function PreviewEscape({
  visible,
  close,
}: {
  visible: boolean
  close: () => void
}) {
  useEffect(() => {
    if (!visible) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    window.addEventListener('keydown', dismiss, true)
    return () => window.removeEventListener('keydown', dismiss, true)
  }, [visible, close])
  return null
}

type SliderProps = ComponentProps<typeof import('react-photo-view').PhotoSlider>
type Picture = SliderProps['images'][number]

const PhotoSlider = lazyPanel<SliderProps>(
  async () => ({
    default: (await import('./document-image-viewer')).PhotoSlider,
  }),
  ({ visible, onClose }) => <PreviewEscape visible={visible} close={onClose} />,
)

const PreviewContext = createContext<{
  add: (element: HTMLElement, src: string) => () => void
  show: (element: HTMLElement) => void
} | null>(null)

export function DocumentImagePreviewProvider({
  children,
  resetKey,
}: {
  children: ReactNode
  resetKey: string
}) {
  const epoch = useDocumentImageEpoch()
  return <Preview key={`${epoch}:${resetKey}`}>{children}</Preview>
}

const precedes = (a: Node, b: Node) =>
  a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING

/**
 * Pictures finish loading in any order. The viewer steps through them as they
 * stand on the page; one that loads while it is open is added at the end.
 */
function Preview({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const added = useRef(0)
  const pictures = useRef(new Map<HTMLElement, Picture>())
  const [viewer, setViewer] = useState({
    images: [] as Picture[],
    index: 0,
    visible: false,
  })
  const preview = useMemo(
    () => ({
      add(element: HTMLElement, src: string) {
        // Warm only for an authorized, previewable blob. A plain thumbnail or
        // an empty chat never needs the fullscreen viewer or its stylesheet.
        if (pictures.current.size === 0) void PhotoSlider.preload()
        const picture = {
          key: ++added.current,
          src,
          originRef: { current: element },
        }
        pictures.current.set(element, picture)
        setViewer((current) =>
          current.visible
            ? { ...current, images: [...current.images, picture] }
            : current,
        )
        return () => {
          pictures.current.delete(element)
          // Its blob is gone with it.
          setViewer((current) => {
            const images = current.images.filter((item) => item !== picture)
            return images.length === current.images.length
              ? current
              : {
                  ...current,
                  images,
                  index: Math.max(
                    0,
                    Math.min(current.index, images.length - 1),
                  ),
                  visible: current.visible && images.length > 0,
                }
          })
        }
      },
      show(element: HTMLElement) {
        const elements = [...pictures.current.keys()].sort((a, b) =>
          precedes(a, b) ? -1 : 1,
        )
        setViewer({
          images: elements.map((item) => pictures.current.get(item)!),
          index: elements.indexOf(element),
          visible: true,
        })
      },
    }),
    [],
  )
  const close = useCallback(
    () => setViewer((current) => ({ ...current, visible: false })),
    [],
  )
  return (
    <PreviewContext.Provider value={preview}>
      {children}
      {/* Retain the slider through its exit animation, even when hidden. */}
      {viewer.images.length > 0 && (
        <PhotoSlider
          images={viewer.images}
          index={viewer.index}
          visible={viewer.visible}
          onIndexChange={(index) =>
            setViewer((current) => ({ ...current, index }))
          }
          onClose={close}
          toolbarRender={({
            rotate,
            onRotate,
            scale,
            onScale,
            visible,
            onClose,
          }) => (
            <>
              <PreviewEscape visible={visible} close={onClose} />
              <button
                type="button"
                aria-label={t('common.documentImage.rotate')}
                onClick={() => onRotate(rotate + 90)}
              >
                <RotateCw />
              </button>
              <button
                type="button"
                aria-label={t('common.documentImage.zoomIn')}
                onClick={() => onScale(scale + 0.5)}
              >
                <ZoomIn />
              </button>
              <button
                type="button"
                aria-label={t('common.documentImage.zoomOut')}
                onClick={() => onScale(Math.max(0.5, scale - 0.5))}
              >
                <ZoomOut />
              </button>
            </>
          )}
        />
      )}
    </PreviewContext.Provider>
  )
}

function PreviewButton({
  src,
  label,
  children,
}: {
  src: string
  label: string
  children: ReactNode
}) {
  const preview = useContext(PreviewContext)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => preview?.add(button.current!, src), [preview, src])
  return (
    <button
      ref={button}
      type="button"
      className="block w-full"
      aria-label={label}
      onClick={() => preview?.show(button.current!)}
    >
      {children}
    </button>
  )
}

interface DocumentImageProps {
  source: DocumentImageSource | null
  alt: string
  className?: string
  style?: CSSProperties
  preview?: boolean
  onClick?: () => void
  retryable?: boolean
}

/** Feature container: native img / PhotoSlider only ever receive owned blobs. */
export function DocumentImage({
  source,
  alt,
  className,
  style,
  preview = false,
  onClick,
  retryable = true,
}: DocumentImageProps) {
  const { t } = useTranslation()
  const image = useDocumentImage(source)
  if (!image.objectUrl)
    return <DocumentImageFeedback image={image} retryable={retryable} />
  const content = (
    <img
      src={image.objectUrl}
      alt={alt}
      className={className}
      style={style}
      onClick={preview ? onClick : undefined}
    />
  )
  return preview ? (
    <PreviewButton
      src={image.objectUrl}
      label={[t('common.documentImage.preview'), alt]
        .filter(Boolean)
        .join(' · ')}
    >
      {content}
    </PreviewButton>
  ) : onClick ? (
    <button
      type="button"
      className="block w-full"
      onClick={onClick}
      aria-label={alt}
    >
      {content}
    </button>
  ) : (
    content
  )
}

export function DocumentImageFeedback({
  image,
  className,
  retryable = true,
}: {
  image: ReturnType<typeof useDocumentImage>
  className?: string
  retryable?: boolean
}) {
  const { t } = useTranslation()
  const error = image.error
  const key =
    image.canSignIn && error instanceof APIError && error.status === 401
      ? 'auth'
      : error instanceof APIError &&
          (error.status === 415 ||
            (error.code === '102' && error.status === 200))
        ? 'invalid'
        : 'unavailable'
  return (
    <div
      className={cn(
        'flex min-h-16 flex-col items-center justify-center gap-2 rounded bg-sunken p-2 text-sm text-fg-subtle',
        className,
      )}
      role={error ? 'status' : undefined}
    >
      <span>
        {t(`common.documentImage.${image.isLoading ? 'loading' : key}`)}
      </span>
      {retryable &&
        !!error &&
        !(error instanceof APIError && [401, 403].includes(error.status)) && (
          <button
            type="button"
            onClick={image.retry}
            className="text-accent-fg underline"
          >
            {t('common.documentImage.retry')}
          </button>
        )}
    </div>
  )
}

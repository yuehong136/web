import { useTranslation } from 'react-i18next'
import type { DocumentParserType } from '@/types/document-parser'
import { getParserImageFileNames } from './parser-image-map'

/**
 * Example pictures by file name. Only their addresses are bundled; the
 * browser fetches a picture when its <img> comes near the viewport.
 */
const CHUNK_METHOD_IMAGES = new Map(
  Object.entries(
    import.meta.glob<string>('@/assets/images/chunk-method/*.webp', {
      eager: true,
      import: 'default',
    }),
  ).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url]),
)

/** How a chunk method works, in full and in pictures. */
export function ParserVisualizationPanel({
  selectedParser,
}: {
  selectedParser: DocumentParserType
}) {
  const { t } = useTranslation()
  const images = getParserImageFileNames(selectedParser)
    .map((name) => CHUNK_METHOD_IMAGES.get(name))
    .filter((url) => url !== undefined)

  return (
    <div className="space-y-space-md rounded-radius-lg bg-sunken p-space-md">
      <p className="text-sm leading-relaxed whitespace-pre-line text-fg-muted">
        {t(
          `knowledge.settings.parserDescription.details.${selectedParser}.description`,
        )}
      </p>
      {images.length > 0 && (
        <ul className="parser-examples">
          {images.map((url, index) => (
            <li key={url}>
              <img
                src={url}
                alt={t('knowledge.settings.parserDescription.exampleAlt', {
                  index: index + 1,
                })}
                loading="lazy"
                decoding="async"
                className="aspect-4/3 w-full rounded-radius-md border border-line-subtle object-cover"
                data-dark-enhance="true"
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

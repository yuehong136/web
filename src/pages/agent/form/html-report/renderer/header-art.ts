/**
 * 报告 Hero 头图:slug → header-artworks/<slug>.jpg。
 *
 * 自包含不变:头图仍以 data-URI 内联进报告 HTML,不引外部 URL/CDN(可离线打开 / 塞 iframe /
 * 进中台)。每张图是一个按需加载的分包,报告用到哪张才下载哪张;渲染器本身(build-report-html)
 * 不再带图,由调用方把取好的 data-URI 经 `options.headerArt` 传入。
 *
 * 加新主题头图:压成 JPEG 放进 header-artworks/,文件名即 slug;设计器下拉项在
 * field-editors/field-options.ts 的 HEADER_ART_OPTIONS 同步加标签(+ i18n)。
 */
const LOADERS = import.meta.glob<string>('./header-artworks/*.jpg', {
  query: '?inline',
  import: 'default',
})

/** 未设头图时的全局默认:「高校·默认」。 */
const DEFAULT_HEADER_ART = 'campus'

const loaderFor = (slug: string) => LOADERS[`./header-artworks/${slug}.jpg`]
const loaded = new Map<string, string>()

/**
 * schema.headerArt → 实际要取的 slug。缺省(未设/空)回落默认头图;显式 'none' 或未注册的
 * slug 返回 undefined(Hero 回退为纯文字头)。
 */
export function headerArtSlug(headerArt?: string): string | undefined {
  const slug = headerArt || DEFAULT_HEADER_ART
  return loaderFor(slug) ? slug : undefined
}

/** 已取过的头图 data-URI;尚未取过返回 undefined。 */
export function getCachedHeaderArt(slug: string): string | undefined {
  return loaded.get(slug)
}

/** 取头图 data-URI;slug 未注册时返回 undefined。 */
export async function loadHeaderArt(slug: string): Promise<string | undefined> {
  const cached = loaded.get(slug)
  if (cached) return cached
  const load = loaderFor(slug)
  if (!load) return undefined
  const art = await load()
  loaded.set(slug, art)
  return art
}

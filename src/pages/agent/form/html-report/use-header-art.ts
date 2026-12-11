/**
 * 报告 Hero 头图的取图状态(头图按需加载,见 renderer/header-art)。
 *
 * - `art`:可交给 buildReportHtml 的 data-URI。换图期间保留上一张,新图到位再换,预览不会
 *   先闪一下纯文字 Hero。
 * - `settled`:`art` 已对应当前选择。要「一次性」构建 srcDoc 的调用方等它为 true。
 */
import { useEffect, useState } from 'react'
import {
  getCachedHeaderArt,
  headerArtSlug,
  loadHeaderArt,
} from './renderer/header-art'

interface SettledArt {
  slug: string
  art: string | undefined
}

export function useHeaderArt(headerArt?: string): {
  art: string | undefined
  settled: boolean
} {
  const slug = headerArtSlug(headerArt)
  const [settled, setSettled] = useState<SettledArt | null>(() => {
    const cached = slug === undefined ? undefined : getCachedHeaderArt(slug)
    return slug !== undefined && cached !== undefined
      ? { slug, art: cached }
      : null
  })

  useEffect(() => {
    if (slug === undefined) return
    let active = true
    const settle = (art: string | undefined) => {
      if (!active) return
      setSettled((current) =>
        current?.slug === slug && current.art === art ? current : { slug, art },
      )
    }
    // 加载失败按无图处理(纯文字 Hero),不让报告卡在加载态。
    loadHeaderArt(slug).then(settle, () => settle(undefined))
    return () => {
      active = false
    }
  }, [slug])

  if (slug === undefined) return { art: undefined, settled: true }
  return { art: settled?.art, settled: settled?.slug === slug }
}

/**
 * Node 侧取 Hero 头图(仅 dev 样张脚本用):header-artworks/<slug>.jpg → data-URI。
 * 与浏览器侧 header-art 的规则一致:未设回落「高校·默认」,'none' 或没有对应文件则无图。
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export function readHeaderArt(headerArt?: string): string | undefined {
  const file = resolve(
    import.meta.dirname,
    `../header-artworks/${headerArt || 'campus'}.jpg`,
  )
  return existsSync(file)
    ? `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`
    : undefined
}

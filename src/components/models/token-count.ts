/**
 * A context or output size the way model catalogs write it: "8K", "128K",
 * "1M". Ported from LobeHub's formatTokenNumber (packages/utils/src/format.ts
 * at e97da401e0): binary kilotokens for mid-range sizes, decimal ones for
 * small and large windows, so 32,768 reads "32K", 131,072 "128K" and
 * 1,048,576 "1M", and both round down. Below 1,024 the count is shown as is,
 * where LobeHub writes "1K".
 */
export function formatTokenCount(count: number): string {
  if (count < 1024) return String(count)
  let kilo = Math.floor(count / 1024)
  if (count < 1024 * 41 || count >= 128_000) kilo = Math.floor(count / 1000)
  if (count === 131_072) return '128K'
  return kilo < 1000 ? `${kilo}K` : `${Math.floor(kilo / 1000)}M`
}

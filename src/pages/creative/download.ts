export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 15000)
}
export function downloadJson(data: unknown, name: string) {
  download(
    new Blob([JSON.stringify(data, null, 2) + '\n'], {
      type: 'application/json',
    }),
    name,
  )
}

/** What a knowledge base takes in one go. */
export const UPLOAD_MAX_SIZE = 1024 * 1024 * 1024
export const UPLOAD_MAX_COUNT = 32

/** What the service can parse; it refuses every other extension. */
const EXTENSIONS = new Set(
  [
    'pdf doc docx ppt pptx xls xlsx csv wps rtf pages numbers key epub',
    'txt md mdx htm html xml yml json jsonl ldjson ini sql eml msg hlp',
    'py js ts java c cpp h cs go php kt sh',
    'jpg jpeg png tif gif webp avif apng svg psd ai eps raw icon ico pcx tga exif fpx cdr pcd dxf ufo',
    'mp3 wav flac ape alac wavpack wv aac ogg vorbis opus',
    'mp4 mov avi mkv mpg mpeg mpe mpa rm rmvb wmv asf asx wvx dat',
  ]
    .join(' ')
    .split(' '),
)

/** Files the operating system leaves in folders. Nobody means to add them. */
const SYSTEM_FILE = /^(\.DS_Store|Thumbs\.db|desktop\.ini|~\$.*)$/i

/** Reading a dropped folder stops here, long after the batch is full. */
const MAX_READ = 2000

export type RejectReason =
  'type' | 'size' | 'duplicate' | 'count' | 'unreadable'

export interface RejectedFile {
  name: string
  reason: RejectReason
}

const keyOf = (file: File) => `${file.name}-${file.size}`

const nameOf = (file: File) => file.webkitRelativePath || file.name

const isSupported = (name: string, allowTsv: boolean) => {
  const separator = name.lastIndexOf('.')
  const ext = name.slice(separator + 1).toLowerCase()
  return separator > 0 && (EXTENSIONS.has(ext) || (allowTsv && ext === 'tsv'))
}

/**
 * Splits chosen files into those to upload and those left out, each with its
 * reason. `listed` files are part of the same batch, `queued` ones are already
 * on their way: neither is added twice, and only the batch has a limit.
 */
export function checkFiles(
  files: readonly File[],
  listed: readonly File[] = [],
  queued: readonly File[] = [],
  allowTsv = false,
): { accepted: File[]; rejected: RejectedFile[] } {
  const seen = new Set([...listed, ...queued].map(keyOf))
  const accepted: File[] = []
  const rejected: RejectedFile[] = []
  for (const file of files) {
    if (SYSTEM_FILE.test(file.name)) continue
    const reason: RejectReason | undefined = !isSupported(file.name, allowTsv)
      ? 'type'
      : file.size > UPLOAD_MAX_SIZE
        ? 'size'
        : seen.has(keyOf(file))
          ? 'duplicate'
          : listed.length + accepted.length >= UPLOAD_MAX_COUNT
            ? 'count'
            : undefined
    if (reason) rejected.push({ name: nameOf(file), reason })
    else {
      seen.add(keyOf(file))
      accepted.push(file)
    }
  }
  return { accepted, rejected }
}

const entryFile = (entry: FileSystemFileEntry) =>
  new Promise<File>((resolve, reject) => entry.file(resolve, reject))

/** A folder hands out its entries in batches until one comes back empty. */
async function entriesOf(folder: FileSystemDirectoryEntry) {
  const reader = folder.createReader()
  const entries: FileSystemEntry[] = []
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    )
    if (!batch.length) return entries
    entries.push(...batch)
  }
}

/**
 * The files in a drop, with those inside folders at any depth. Call it while
 * the drop event is being handled: the browser empties the transfer after.
 */
export async function readDrop(
  transfer: DataTransfer,
): Promise<{ files: File[]; rejected: RejectedFile[] }> {
  const files: File[] = []
  const rejected: RejectedFile[] = []
  const items = [...transfer.items].filter((item) => item.kind === 'file')
  const sources = items.map(
    (item) => item.webkitGetAsEntry?.() ?? item.getAsFile(),
  )
  if (!items.length) files.push(...transfer.files)

  const read = async (source: FileSystemEntry | File | null) => {
    if (!source) return
    if (source instanceof File) {
      files.push(source)
      return
    }
    const path = source.fullPath.replace(/^\//, '') || source.name
    try {
      if (source.isFile)
        files.push(await entryFile(source as FileSystemFileEntry))
      else if (source.name.startsWith('.'))
        rejected.push({ name: path, reason: 'type' })
      else {
        for (const entry of await entriesOf(
          source as FileSystemDirectoryEntry,
        )) {
          if (files.length >= MAX_READ) {
            rejected.push({ name: path, reason: 'count' })
            return
          }
          await read(entry)
        }
      }
    } catch {
      rejected.push({ name: path, reason: 'unreadable' })
    }
  }
  for (const source of sources) await read(source)
  return { files, rejected }
}

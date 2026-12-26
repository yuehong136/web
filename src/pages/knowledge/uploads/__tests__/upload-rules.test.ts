import { describe, expect, it } from 'vitest'
import { confirmUpload } from '../confirm-upload'
import {
  checkFiles,
  readDrop,
  UPLOAD_MAX_COUNT,
  UPLOAD_MAX_SIZE,
} from '../upload-rules'

const file = (name: string, size = 4) => {
  const result = new File(['x'], name)
  Object.defineProperty(result, 'size', { value: size })
  return result
}
const reasons = (result: ReturnType<typeof checkFiles>) =>
  result.rejected.map(({ name, reason }) => [name, reason])

describe('checkFiles', () => {
  it('only admits TSV for an enabled table pipeline and keeps all other checks', () => {
    const rows = file('rows.TSV')
    expect(reasons(checkFiles([rows]))).toEqual([['rows.TSV', 'type']])
    const result = checkFiles(
      [rows, rows, file('large.tsv', UPLOAD_MAX_SIZE + 1), file('bad.exe')],
      [],
      [],
      true,
    )
    expect(result.accepted).toEqual([rows])
    expect(reasons(result)).toEqual([
      ['rows.TSV', 'duplicate'],
      ['large.tsv', 'size'],
      ['bad.exe', 'type'],
    ])
  })
  it('names every file it leaves out, with the reason', () => {
    const waiting = file('waiting.pdf')
    const result = checkFiles(
      [
        file('a.PDF'),
        file('setup.exe'),
        file('README'),
        file('.gitignore'),
        file('film.mp4', UPLOAD_MAX_SIZE + 1),
        file('a.PDF'),
        file('listed.md'),
        file('waiting.pdf'),
        // Same name, other content: a different file.
        file('a.PDF', 5),
      ],
      [file('listed.md')],
      [waiting],
    )
    expect(result.accepted.map(({ name }) => name)).toEqual(['a.PDF', 'a.PDF'])
    expect(reasons(result)).toEqual([
      ['setup.exe', 'type'],
      ['README', 'type'],
      ['.gitignore', 'type'],
      ['film.mp4', 'size'],
      ['a.PDF', 'duplicate'],
      ['listed.md', 'duplicate'],
      ['waiting.pdf', 'duplicate'],
    ])
  })

  it('counts the batch, not what is already on its way', () => {
    const files = Array.from({ length: UPLOAD_MAX_COUNT }, (_, index) =>
      file(`${index}.txt`),
    )
    const result = checkFiles(files, [file('listed.txt')], [file('sent.txt')])
    expect(result.accepted).toHaveLength(UPLOAD_MAX_COUNT - 1)
    expect(reasons(result)).toEqual([[`${UPLOAD_MAX_COUNT - 1}.txt`, 'count']])
  })

  it('passes over files the operating system leaves in folders', () => {
    const result = checkFiles(
      ['.DS_Store', 'Thumbs.db', 'desktop.ini', '~$report.docx'].map((name) =>
        file(name),
      ),
    )
    expect(result).toEqual({ accepted: [], rejected: [] })
  })
})

type Entry = FileSystemEntry
const fileEntry = (fullPath: string, broken = false): Entry =>
  ({
    isFile: true,
    isDirectory: false,
    name: fullPath.split('/').at(-1),
    fullPath,
    file: (done: (value: File) => void, fail: (error: unknown) => void) =>
      broken
        ? fail(new Error('gone'))
        : done(new File(['x'], fullPath.split('/').at(-1)!)),
  }) as unknown as Entry
const folderEntry = (
  fullPath: string,
  children: Entry[],
  batchSize = 2,
): Entry =>
  ({
    isFile: false,
    isDirectory: true,
    name: fullPath.split('/').at(-1),
    fullPath,
    createReader: () => {
      let read = 0
      return {
        // Chrome answers with at most 100 entries a time.
        readEntries: (done: (entries: Entry[]) => void) =>
          done(children.slice(read, (read += batchSize))),
      }
    },
  }) as unknown as Entry
const transfer = (entries: Entry[]) =>
  ({
    items: entries.map((entry) => ({
      kind: 'file',
      webkitGetAsEntry: () => entry,
    })),
    files: [],
  }) as unknown as DataTransfer

describe('readDrop', () => {
  it('reads folders to the bottom, in as many batches as it takes', async () => {
    const result = await readDrop(
      transfer([
        fileEntry('/top.pdf'),
        folderEntry('/reports', [
          fileEntry('/reports/1.pdf'),
          fileEntry('/reports/2.pdf'),
          fileEntry('/reports/3.pdf'),
          folderEntry('/reports/2025', [
            folderEntry('/reports/2025/q1', [
              fileEntry('/reports/2025/q1/deep.md'),
            ]),
          ]),
          folderEntry('/reports/.git', [fileEntry('/reports/.git/HEAD.txt')]),
        ]),
      ]),
    )
    expect(result.files.map(({ name }) => name)).toEqual([
      'top.pdf',
      '1.pdf',
      '2.pdf',
      '3.pdf',
      'deep.md',
    ])
    expect(result.rejected).toEqual([{ name: 'reports/.git', reason: 'type' }])
  })

  it('reports a file it cannot read and carries on', async () => {
    const result = await readDrop(
      transfer([
        folderEntry('/reports', [
          fileEntry('/reports/locked.pdf', true),
          fileEntry('/reports/open.pdf'),
        ]),
      ]),
    )
    expect(result.files.map(({ name }) => name)).toEqual(['open.pdf'])
    expect(result.rejected).toEqual([
      { name: 'reports/locked.pdf', reason: 'unreadable' },
    ])
  })

  it('takes plain files where the browser has no entries', async () => {
    const dropped = new File(['x'], 'a.pdf')
    const item = { kind: 'file', getAsFile: () => dropped }
    expect(
      await readDrop({
        items: [item, { kind: 'string' }],
        files: [dropped],
      } as unknown as DataTransfer),
    ).toEqual({ files: [dropped], rejected: [] })
    expect(
      (
        await readDrop({
          items: [],
          files: [dropped],
        } as unknown as DataTransfer)
      ).files,
    ).toEqual([dropped])
  })
})

describe('confirmUpload', () => {
  const sent = { name: 'first.txt' }

  it('accepts the document made from the file, also under a new number', () => {
    for (const name of ['first.txt', 'first(1).txt', 'first(12).txt'])
      expect(
        confirmUpload(sent, 'kb', [{ id: 'doc', name, dataset_id: 'kb' }]),
      ).toEqual({ id: 'doc', name })
    // Older services leave the dataset out.
    expect(
      confirmUpload(sent, 'kb', [{ id: 'doc', name: 'first.txt' }]),
    ).toEqual({
      id: 'doc',
      name: 'first.txt',
    })
  })

  it.each([
    ['nothing', undefined],
    ['no list', {}],
    ['an empty list', []],
    ['a null document', [null]],
    ['a missing id', [{ name: 'first.txt', dataset_id: 'kb' }]],
    ['an empty id', [{ id: '', name: 'first.txt' }]],
    ['a padded id', [{ id: ' doc', name: 'first.txt' }]],
    ['no name', [{ id: 'doc' }]],
    ['another file', [{ id: 'doc', name: 'other.txt', dataset_id: 'kb' }]],
    [
      'another dataset',
      [{ id: 'doc', name: 'first.txt', dataset_id: 'other' }],
    ],
    [
      'more documents than files',
      [
        { id: 'one', name: 'first.txt' },
        { id: 'two', name: 'first.txt' },
      ],
    ],
  ])('does not take %s for an uploaded file', (_label, response) => {
    expect(confirmUpload(sent, 'kb', response)).toBeUndefined()
  })
})

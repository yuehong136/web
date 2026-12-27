import { DocumentParserType } from '@/types/document-parser'

interface Drawing {
  /** What becomes one chunk each: x, y, width, height. */
  chunks: readonly (readonly [number, number, number, number])[]
  /** What the document holds, drawn as strokes. */
  ink: string
}

const lines = (x: number, y: number, widths: readonly number[]) =>
  widths.map((width, index) => `M${x} ${y + index * 4}h${width}`).join('')

/** Small documents, 56 by 42, with their chunks around them. */
const DRAWINGS: Record<DocumentParserType, Drawing> = {
  [DocumentParserType.Naive]: {
    chunks: [
      [6, 2, 44, 12],
      [6, 15, 44, 12],
      [6, 28, 44, 12],
    ],
    ink:
      lines(10, 6, [36, 28]) +
      lines(10, 19, [32, 36]) +
      lines(10, 32, [36, 20]),
  },
  [DocumentParserType.Paper]: {
    chunks: [
      [12, 2, 32, 10],
      [6, 14, 21, 26],
      [29, 14, 21, 12],
      [29, 28, 21, 12],
    ],
    ink:
      lines(16, 5, [24, 24]) +
      lines(10, 19, [13, 13, 13, 13, 8]) +
      lines(33, 18, [13, 10]) +
      lines(33, 32, [13, 10]),
  },
  [DocumentParserType.Presentation]: {
    chunks: [
      [3, 5, 23, 15],
      [30, 5, 23, 15],
      [3, 23, 23, 15],
      [30, 23, 23, 15],
    ],
    ink: 'M7 9h9M7 14h15M34 9h9M34 16v-3M38 16v-5M42 16v-3M7 27h9M7 32h15M34 27h9M34 32h15',
  },
  [DocumentParserType.Table]: {
    chunks: [
      [4, 11, 48, 8],
      [4, 21, 48, 8],
      [4, 31, 48, 8],
    ],
    ink: 'M8 6h8M24 6h8M40 6h8M8 15h6M24 15h8M40 15h5M8 25h8M24 25h5M40 25h8M8 35h5M24 35h8M40 35h6',
  },
  [DocumentParserType.Qa]: {
    chunks: [
      [4, 3, 48, 17],
      [4, 22, 48, 17],
    ],
    ink:
      'M9 8h3M9 15h3M9 27h3M9 34h3' +
      lines(17, 8, [20]) +
      lines(17, 13, [30, 24]) +
      lines(17, 27, [24]) +
      lines(17, 32, [30, 18]),
  },
  [DocumentParserType.Book]: {
    chunks: [
      [3, 4, 24, 34],
      [29, 4, 24, 14],
      [29, 20, 24, 18],
    ],
    ink:
      lines(7, 9, [10]) +
      lines(7, 15, [16, 16, 16, 16, 10]) +
      lines(33, 9, [10, 16]) +
      lines(33, 25, [10, 16, 12]),
  },
  [DocumentParserType.Manual]: {
    chunks: [
      [5, 2, 46, 20],
      [5, 24, 46, 16],
    ],
    ink:
      lines(9, 7, [14]) +
      lines(9, 13, [18, 18]) +
      'M33 7h13v10h-13zM35 15l3-4 3 3 2-1 2 2' +
      lines(9, 29, [14]) +
      lines(9, 34, [36]),
  },
  [DocumentParserType.Laws]: {
    chunks: [
      [6, 2, 44, 11],
      [10, 15, 40, 11],
      [10, 28, 40, 11],
    ],
    ink:
      'M10 6h2M14 19h2M14 32h2' +
      lines(16, 6, [28, 22]) +
      lines(20, 19, [24, 18]) +
      lines(20, 32, [24, 14]),
  },
  [DocumentParserType.Resume]: {
    chunks: [
      [6, 3, 44, 12],
      [6, 17, 21, 22],
      [29, 17, 21, 22],
    ],
    ink:
      'M12.5 6.2a1.6 1.6 0 1 0 .1 0M9.5 12c1-2.4 5-2.4 6 0' +
      lines(21, 7, [16, 24]) +
      lines(10, 22, [8, 13, 13, 9]) +
      lines(33, 22, [8, 13, 10]),
  },
  [DocumentParserType.Picture]: {
    chunks: [[8, 4, 40, 34]],
    ink: 'M13 32l9-12 7 8 5-5 9 9M36.5 11a3 3 0 1 0 .1 0',
  },
  [DocumentParserType.Audio]: {
    chunks: [[4, 8, 48, 26]],
    ink: 'M10 19v4M15 16v10M20 12v18M25 17v8M30 14v14M35 18v6M40 13v16M45 18v6',
  },
  [DocumentParserType.Email]: {
    chunks: [
      [6, 3, 44, 22],
      [6, 28, 30, 11],
    ],
    ink:
      'M10 8h6M10 12h6M10 33.5h3' +
      lines(19, 8, [20, 14]) +
      lines(10, 18, [36, 24]) +
      lines(17, 33.5, [14]),
  },
  [DocumentParserType.One]: {
    chunks: [[8, 2, 40, 38]],
    ink: lines(13, 8, [16]) + lines(13, 14, [30, 30, 24, 30, 30, 16]),
  },
  [DocumentParserType.KnowledgeGraph]: {
    chunks: [
      [4, 5, 18, 14],
      [4, 23, 18, 14],
    ],
    ink:
      lines(8, 10, [10, 7]) +
      lines(8, 28, [10, 7]) +
      'M32 12l12 9M32 30l12-9M32 12v18M31 9.4a2.6 2.6 0 1 0 .1 0M31 27.4a2.6 2.6 0 1 0 .1 0M46 18.4a2.6 2.6 0 1 0 .1 0',
  },
  [DocumentParserType.Tag]: {
    chunks: [
      [4, 3, 48, 11],
      [4, 16, 48, 11],
      [4, 29, 48, 11],
    ],
    ink:
      lines(8, 7, [18, 12]) +
      lines(8, 20, [18, 14]) +
      lines(8, 33, [18, 10]) +
      'M33 6h13v5h-13l-2.5-2.5zM33 19h13v5h-13l-2.5-2.5zM33 32h13v5h-13l-2.5-2.5z',
  },
}

/** How a method cuts up its documents: the outlines are the chunks. */
export function ParserArt({ parser }: { parser: DocumentParserType }) {
  const { chunks, ink } = DRAWINGS[parser]
  return (
    <svg viewBox="0 0 56 42" aria-hidden="true" className="parser-art">
      {chunks.map(([x, y, width, height]) => (
        <rect key={`${x}-${y}`} {...{ x, y, width, height }} rx="2" />
      ))}
      <path d={ink} />
    </svg>
  )
}

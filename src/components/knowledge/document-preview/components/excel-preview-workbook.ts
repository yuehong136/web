const SPREADSHEET_NS =
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const XMLNS_NS = 'http://www.w3.org/2000/xmlns/'
const WORKBOOK_PATH = 'xl/workbook.xml'
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const DISPIMG_FORMULA = /^\s*=?\s*@?(?:_xlfn\.)?(?:_xlws\.)?DISPIMG\s*\(/i

export function isLegacyExcelWorkbook(data: ArrayBuffer) {
  const header = new Uint8Array(data, 0, Math.min(data.byteLength, 8))
  if (OLE_SIGNATURE.every((byte, index) => header[index] === byte)) return true

  // Excel 2–4 can store raw BIFF records without an OLE container.
  return (
    header[0] === 0x09 &&
    [0x00, 0x02, 0x04, 0x08].includes(header[1]) &&
    [0x04, 0x06, 0x08, 0x10].includes(header[2]) &&
    header[3] === 0
  )
}

// The preview renderer matches unprefixed SpreadsheetML tag names.
function normalizeSpreadsheetPrefixes(document: Document) {
  let changed = false
  for (const element of Array.from(
    document.getElementsByTagNameNS(SPREADSHEET_NS, '*'),
  )) {
    if (!element.prefix) continue
    const replacement = document.createElementNS(
      SPREADSHEET_NS,
      element.localName,
    )
    for (const attribute of element.attributes) {
      // A retained alias for this namespace can put the prefix back on serialization.
      if (
        attribute.namespaceURI === XMLNS_NS &&
        (attribute.localName === 'xmlns' || attribute.value === SPREADSHEET_NS)
      )
        continue
      replacement.setAttributeNS(
        attribute.namespaceURI,
        attribute.name,
        attribute.value,
      )
    }
    while (element.firstChild) replacement.appendChild(element.firstChild)
    element.replaceWith(replacement)
    changed = true
  }
  return changed
}

function replaceWpsImageFormulas(document: Document, imagePlaceholder: string) {
  let changed = false
  for (const formula of Array.from(
    document.getElementsByTagNameNS(SPREADSHEET_NS, 'f'),
  )) {
    const cell = formula.parentElement
    if (
      cell?.localName !== 'c' ||
      !DISPIMG_FORMULA.test(formula.textContent ?? '')
    )
      continue

    // Replace this cell's formula and cached result. Other formulas stay intact.
    for (const child of Array.from(cell.children)) {
      if (
        child.namespaceURI === SPREADSHEET_NS &&
        ['f', 'v', 'is'].includes(child.localName)
      )
        child.remove()
    }
    const inlineString = document.createElementNS(SPREADSHEET_NS, 'is')
    const text = document.createElementNS(SPREADSHEET_NS, 't')
    text.textContent = imagePlaceholder
    inlineString.append(text)
    cell.prepend(inlineString)
    cell.setAttribute('t', 'inlineStr')
    changed = true
  }
  return changed
}

export async function prepareExcelPreview(
  data: ArrayBuffer,
  imagePlaceholder: string,
) {
  if (isLegacyExcelWorkbook(data)) {
    // The previewer's bundled converter does not decode all legacy code pages.
    const [xlsx, codepages] = await Promise.all([
      import('xlsx'),
      import('xlsx/dist/cpexcel.full.mjs'),
    ])
    xlsx.set_cptable(codepages)
    const workbook = xlsx.read(data, { cellHTML: false, cellStyles: true })
    return xlsx.write(workbook, {
      bookType: 'xlsx',
      type: 'array',
      cellStyles: true,
      compression: true,
    }) as ArrayBuffer
  }

  const header = new Uint8Array(data, 0, Math.min(data.byteLength, 4))
  if (header[0] !== 0x50 || header[1] !== 0x4b) return data

  try {
    const { default: JSZip } = await import('jszip')
    const zip = await JSZip.loadAsync(data)
    const workbook = zip.file(WORKBOOK_PATH)
    if (!workbook) return data

    const parser = new DOMParser()
    const workbookXml = parser.parseFromString(
      await workbook.async('string'),
      'application/xml',
    )
    const root = workbookXml.documentElement
    if (root.localName !== 'workbook' || root.namespaceURI !== SPREADSHEET_NS)
      return data

    const hasPrefixes = root.prefix !== null
    const hasWpsImages = Boolean(zip.file('xl/cellimages.xml'))
    if (!hasPrefixes && !hasWpsImages) return data

    const serializer = new XMLSerializer()
    let changed = false
    for (const part of zip.file(
      /^xl\/(?:(?:workbook|styles|sharedStrings)\.xml|worksheets\/[^/]+\.xml)$/,
    )) {
      const isWorksheet = part.name.startsWith('xl/worksheets/')
      if (!hasPrefixes && !isWorksheet) continue

      const document =
        part.name === WORKBOOK_PATH
          ? workbookXml
          : parser.parseFromString(
              await part.async('string'),
              'application/xml',
            )
      const normalized = hasPrefixes && normalizeSpreadsheetPrefixes(document)
      const replaced =
        hasWpsImages &&
        isWorksheet &&
        replaceWpsImageFormulas(document, imagePlaceholder)
      if (normalized || replaced) {
        zip.file(part.name, serializer.serializeToString(document))
        changed = true
      }
    }
    return changed
      ? await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
      : data
  } catch {
    // Give the preview renderer the original bytes if compatibility repair fails.
    return data
  }
}

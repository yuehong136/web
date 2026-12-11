/**
 * The cascade order of CSS layers in the documents of a build. A layer counts
 * from the sheet that first names it, in the order a document links its
 * sheets. A split-out sheet that names only its own layer therefore puts that
 * layer below the reset wherever a document links it ahead of the main sheet,
 * and its rules stop applying. Only the built documents show the link order.
 */

/** Layers in the order `css` first names them, added to `order`. */
export function layerOrder(css, order = []) {
  for (const match of css.matchAll(/@layer\s+([\w\s,.-]+?)\s*[;{]/g)) {
    for (const name of match[1].split(',').map((part) => part.trim())) {
      if (name && !order.includes(name)) order.push(name)
    }
  }
  return order
}

/** The `href`s of the style sheets an HTML document links, in order. */
export function linkedStyleSheets(html) {
  const sheets = []
  for (const [tag] of html.matchAll(/<link\b[^>]*>/g)) {
    if (!/\brel=["']?stylesheet\b/.test(tag)) continue
    const href = /\bhref=["']?([^"'\s>]+)/.exec(tag)?.[1]
    if (href) sheets.push(href.replace(/[?#].*$/, ''))
  }
  return sheets
}

/**
 * What is wrong with the layer order of each document.
 *
 *   canonical   the intended order, lowest first
 *   documents   [{ name, sheets: [{ name, css }] }], sheets in link order
 *   sheets      [{ name, css }], every style sheet of the build
 *
 * A layer some sheet of the build names has to be named by the sheets a
 * document links: named first by a sheet that loads later, it would land
 * above every other layer.
 */
export function findLayerOrderProblems({ canonical, documents, sheets }) {
  const problems = []
  for (const document of documents) {
    const order = []
    let culprit = null
    for (const sheet of document.sheets) {
      layerOrder(sheet.css, order)
      const stated = order.filter((name) => canonical.includes(name))
      const expected = canonical.filter((name) => order.includes(name))
      if (!culprit && stated.join() !== expected.join()) culprit = sheet.name
    }
    if (culprit)
      problems.push({
        document: document.name,
        kind: 'order',
        sheet: culprit,
        order: order.filter((name) => canonical.includes(name)),
      })
    const missing = canonical.filter((name) => !order.includes(name))
    if (missing.length)
      problems.push({ document: document.name, kind: 'missing', missing })
    for (const sheet of sheets) {
      const late = layerOrder(sheet.css).filter((name) => !order.includes(name))
      if (late.length)
        problems.push({
          document: document.name,
          kind: 'late',
          sheet: sheet.name,
          layers: late,
        })
    }
  }
  return problems
}

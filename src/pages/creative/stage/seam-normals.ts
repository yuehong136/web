import { BufferAttribute, BufferGeometry } from 'three'

// A flat sheet repeats the vertices along its cuts. They share one place on the
// body and one skin, so light must still see a single surface there.
export function seams(g: BufferGeometry): BufferAttribute | undefined {
  const { index } = g
  if (!index || !g.hasAttribute('uv')) return
  const fields = ['position', 'skinIndex', 'skinWeight'].map((k) =>
    g.getAttribute(k),
  )
  const first = new Map<string, number>()
  const owner = new Uint32Array(fields[0].count)
  for (let i = 0; i < owner.length; i++) {
    const key = fields
      .map((f) =>
        Array.from({ length: f.itemSize }, (_, k) => f.getComponent(i, k)),
      )
      .join()
    const old = first.get(key)
    owner[i] = old ?? i
    if (old === undefined) first.set(key, i)
  }
  if (first.size === owner.length) return
  return new BufferAttribute(owner, 1)
}

export function weldNormals(g: BufferGeometry, owner: BufferAttribute) {
  const source = g.index!
  const order = new Uint32Array(source.count)
  for (let i = 0; i < order.length; i++) order[i] = owner.getX(source.getX(i))
  const whole = new BufferGeometry()
  whole.setAttribute('position', g.getAttribute('position'))
  whole.setIndex(new BufferAttribute(order, 1))
  if (g.hasAttribute('normal'))
    whole.setAttribute('normal', g.getAttribute('normal'))
  whole.computeVertexNormals()
  const normal = whole.getAttribute('normal')
  for (let i = 0; i < owner.count; i++) {
    const k = owner.getX(i)
    if (k !== i)
      normal.setXYZ(i, normal.getX(k), normal.getY(k), normal.getZ(k))
  }
  normal.needsUpdate = true
  g.setAttribute('normal', normal)
}

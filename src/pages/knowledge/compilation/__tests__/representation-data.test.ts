import { expect, it } from 'vitest'
import { indexGraph } from '../representation-data'

it('distinguishes Wiki nodes with identical bare slugs by type, never guessing missing endpoints', () => {
  const { nodes, edges } = indexGraph(
    {
      entities: [
        { type: 'concept', slug: 'earth', name: 'Earth' },
        { type: 'entity', slug: 'earth', name: 'Earth' },
      ],
      relations: [
        { from_type: 'concept', from: 'earth', to_type: 'entity', to: 'earth' },
        { from: 'earth', to: 'entity/earth' },
      ],
    },
    undefined,
    '?',
  ).data
  expect(nodes).toHaveLength(2)
  expect(edges).toEqual([
    expect.objectContaining({ source: nodes[0].id, target: nodes[1].id }),
  ])
})

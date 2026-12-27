import { describe, expect, it } from 'vitest'
import {
  agentListRequest,
  readAgentListState,
  writeAgentListState,
} from '../agent-list-params'

const read = (search: string) => readAgentListState(new URLSearchParams(search))
const defaults = read('')

describe('the address of the agent list', () => {
  it('leaves defaults out and keeps what belongs to somebody else', () => {
    expect(
      writeAgentListState(new URLSearchParams('create=1'), defaults).toString(),
    ).toBe('create=1')
  })

  it('brings back what it wrote', () => {
    const state = {
      ...defaults,
      keywords: 'cv',
      type: ['pipeline', 'Customer Support'],
      tags: ['a,b', 'ops'],
      owners: ['luna'],
      sort: 'name' as const,
      time: 'compact' as const,
      page: 3,
      pageSize: 48,
    }
    const search = writeAgentListState(new URLSearchParams(), state)
    expect(readAgentListState(search)).toEqual(state)
  })

  it('reads the names the service uses, and writes its own from then on', () => {
    const search = new URLSearchParams(
      'keywords=cv&canvas_type=acme_hr_flow&canvas_category=dataflow_canvas&tags=hr,ops&owner_ids=luna,max&page_size=24',
    )
    const state = readAgentListState(search)
    expect(state).toMatchObject({
      keywords: 'cv',
      type: ['pipeline', 'acme_hr_flow'],
      tags: ['hr', 'ops'],
      owners: ['luna', 'max'],
      pageSize: 24,
    })
    expect(writeAgentListState(search, state).toString()).toBe(
      'q=cv&type=pipeline&type=acme_hr_flow&tag=hr&tag=ops&owner=luna&owner=max&size=24',
    )
  })

  it('ignores values it could not have written', () => {
    expect(
      read(
        `page=-2&size=7&sort=random&time=never&type=${'x'.repeat(33)}&type=&tag=%20`,
      ),
    ).toEqual(defaults)
  })

  it('asks for the kind and the stored label apart, sorted by the service', () => {
    expect(
      agentListRequest(read('type=agent&type=acme_hr_flow&sort=name&page=2')),
    ).toMatchObject({
      page: 2,
      orderby: 'title',
      desc: false,
      canvas_category: 'agent_canvas',
      canvas_type: 'acme_hr_flow',
    })
    // Everything of the chosen owners comes in one answer.
    expect(agentListRequest(read('owner=luna&page=2')).page).toBe(1)
  })
})

it('filters groups by category while retaining custom canvas labels and owners', () => {
  const input = read(
    'canvas_category=compilation_template_group&owner=user&sort=name',
  )
  expect(agentListRequest(input)).toMatchObject({
    canvas_category: 'compilation_template_group',
    canvas_type: undefined,
    owner_ids: ['user'],
    orderby: 'title',
    desc: false,
  })
  expect(agentListRequest(read('type=compilation'))).toMatchObject({
    canvas_category: undefined,
    canvas_type: 'compilation',
  })
  expect(writeAgentListState(new URLSearchParams(), input).get('type')).toBe(
    'compilation_template_group',
  )
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { withUnfinishedTurns } from '../unfinished-turns'

interface Message {
  role: string
  id: string
  content: string
  isCutOff?: boolean
  turn?: { id: string; created_at?: number }
}
const turn = (id: string, question: string, answer: string, isCutOff = false) =>
  [
    { role: 'user', id, content: question },
    {
      role: 'assistant',
      id: `${id}-answer`,
      content: answer,
      isCutOff,
      ...(isCutOff ? {} : { turn: { id, created_at: 1 } }),
    },
  ] satisfies Message[]
const merged = (saved: Message[], shown: Message[]) =>
  withUnfinishedTurns(saved, shown, (answer) => answer.isCutOff === true).map(
    ({ content }) => content,
  )

test('an edited question stays when its answer broke off, though the service has the old one', () => {
  const saved = [...turn('a', 'one', 're: one'), ...turn('b', 'two', 're: two')]
  assert.deepEqual(
    merged(saved, [
      ...turn('a', 'one', 're: one'),
      ...turn('b', 'two, but shorter', 'half', true),
    ]),
    ['one', 're: one', 'two, but shorter', 'half'],
  )
})

test('an answer the service completed replaces the part of it that was shown', () => {
  assert.deepEqual(
    merged(turn('b', 'two', 're: two'), turn('b', 'two', 're:', true)),
    ['two', 're: two'],
  )
  // Also after an edit: the service has read the new question by then.
  assert.deepEqual(
    merged(
      turn('b', 'two, but shorter', 'short'),
      turn('b', 'two, but shorter', 'sh', true),
    ),
    ['two, but shorter', 'short'],
  )
})

test('a question that was never stored keeps its place between the others', () => {
  const [one, two, three] = [
    turn('a', 'one', 're: one'),
    turn('b', 'two', '', true),
    turn('c', 'three', 're: three'),
  ]
  assert.deepEqual(merged([...one, ...three], [...one, ...two, ...three]), [
    'one',
    're: one',
    'two',
    '',
    'three',
    're: three',
  ])
})

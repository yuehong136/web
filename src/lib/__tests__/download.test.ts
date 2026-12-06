import assert from 'node:assert/strict'
import test from 'node:test'
import { serializeJsonForDownload } from '../download'

test('sorts JSON object keys recursively and preserves array order and Unicode', () => {
  const input = { z: null, a: [{ z: '中文', a: false }, ['β', '한글'], 0] }
  const expected = [
    '{',
    '  "a": [',
    '    {',
    '      "a": false,',
    '      "z": "中文"',
    '    },',
    '    [',
    '      "β",',
    '      "한글"',
    '    ],',
    '    0',
    '  ],',
    '  "z": null',
    '}',
  ].join('\n')
  const json = serializeJsonForDownload(input)
  assert.equal(json, expected)
  assert.deepEqual(JSON.parse(json), input)
  assert.deepEqual(Object.keys(input), ['z', 'a'])
  assert.equal(
    serializeJsonForDownload({
      a: [{ a: false, z: '中文' }, ['β', '한글'], 0],
      z: null,
    }),
    json,
  )
})

test('retains special JSON keys and native JSON value handling', () => {
  const data = {
    parsed: JSON.parse('{"z":1,"__proto__":{"x":"保留"},"a":0}'),
    when: new Date('2026-12-01T00:00:00.000Z'),
    values: [undefined, NaN, false],
    omitted: undefined,
    custom: { toJSON: () => ({ z: 'one', a: 'two' }) },
  }
  const serialized = serializeJsonForDownload(data)
  assert.deepEqual(JSON.parse(serialized), JSON.parse(JSON.stringify(data)))
  assert.deepEqual(Object.keys(JSON.parse(serialized).parsed), [
    '__proto__',
    'a',
    'z',
  ])
  assert.equal(serializeJsonForDownload('原样文本'), '"原样文本"')
})

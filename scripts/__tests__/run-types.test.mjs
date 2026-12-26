import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  generateRunTypes,
  schemaPath,
  typesPath,
} from '../generate-run-types.mjs'

const lf = async (file) =>
  (await readFile(file, 'utf8')).replaceAll('\r\n', '\n')

test('the types of the run contract are the ones of its schema', async () => {
  assert.equal(
    await generateRunTypes(await lf(schemaPath)),
    await lf(typesPath),
  )
})

test('every change of the contract changes the types', async () => {
  const types = await lf(typesPath)
  const changes = {
    'a new state': (schema) => schema.$defs.RunStatus.enum.push('paused'),
    'a new field': (schema) => {
      schema.$defs.RunEntry.properties.cost = { type: 'number' }
    },
    'a field that may be missing': (schema) => {
      schema.$defs.EventPage.required = ['events']
    },
    'content of an event': (schema) => {
      schema.$defs.Failed.properties.code = { type: 'integer' }
    },
  }
  for (const [name, change] of Object.entries(changes)) {
    const schema = JSON.parse(await lf(schemaPath))
    change(schema)
    assert.notEqual(await generateRunTypes(JSON.stringify(schema)), types, name)
  }
})

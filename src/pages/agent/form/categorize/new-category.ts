import { humanId } from 'human-id'
import { v4 as uuid } from 'uuid'

/** An empty category. Its uuid is also the id of its handle on the canvas. */
export const newCategory = () => ({
  name: humanId(),
  description: '',
  examples: [{ value: '' }],
  uuid: uuid(),
})

import { fixedChunkerForm } from '../constant/fixed-chunkers'
import { Output, buildOutputList } from './components'

export function FixedChunkerForm() {
  return (
    <div className="p-space-base">
      <Output list={buildOutputList(fixedChunkerForm.outputs)} />
    </div>
  )
}

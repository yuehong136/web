import { sweep, type SweepInput } from '@/pages/creative/stage/prop-sweep'

self.onmessage = (event: MessageEvent<SweepInput>) => {
  self.postMessage(sweep(event.data))
}

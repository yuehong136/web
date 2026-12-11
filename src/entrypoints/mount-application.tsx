import type { ReactNode } from 'react'
import { Application } from '@/App'
import { getAppRouter } from '@/lib/router'
import { whenRouterCanRender } from '@/lib/route-loading'
import type { ApplicationComposition } from '@/platform'
import { mountWhenReady } from './render-root'
import { ClientRuntime } from './runtime-selection'

/** Settles in a later task, after everything the current one has queued. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })
}

export function mountApplication(
  composition: ApplicationComposition,
  runtime: ClientRuntime.WEB | ClientRuntime.DESKTOP,
): void {
  // Creating the router starts the first navigation, so the page's code and
  // strings load while the document still shows its placeholder. The first
  // render is the workbench frame as soon as its code is in, with the page
  // following; a page without the frame renders once it is complete.
  //
  // The router is created one task later, so that the frame's strings are
  // asked for first. They are requested as the entry evaluates, but the build
  // defers an import without preloads by a microtask, while a route's files
  // go out as preload links the moment the router asks for them: created in
  // the same task, the router would put a page's whole file list ahead of the
  // strings on a connection that queues requests (HTTP/1.1 sends six at a
  // time), and the first render would wait behind all of it.
  mountWhenReady(
    <Application composition={composition} />,
    runtime,
    nextTask().then(() => whenRouterCanRender(getAppRouter())),
  )
}

export function mountFailure(node: ReactNode): void {
  mountWhenReady(node, ClientRuntime.INCOMPATIBLE)
}

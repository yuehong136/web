import { act } from 'react'

/**
 * jsdom has no animations, so layers leave at once. This gives every element
 * marked as ending one animation that runs until `finish` is called.
 */
export function stubExitAnimations() {
  const pending: (() => void)[] = []
  let finished = false
  class Effect {
    constructor(readonly target: Element) {}
    getTiming = () => ({ duration: 200, iterations: 1 })
  }
  Object.assign(globalThis, { KeyframeEffect: Effect })
  Object.assign(Element.prototype, {
    getAnimations(this: Element, options?: { subtree?: boolean }) {
      const nodes = options?.subtree
        ? [this, ...this.querySelectorAll('*')]
        : [this]
      return nodes
        .filter((node) => !finished && node.hasAttribute('data-ending-style'))
        .map((node) => ({
          effect: new Effect(node),
          finished: new Promise<void>((resolve) => pending.push(resolve)),
          cancel() {},
        }))
    },
  })
  return {
    finish: () =>
      act(async () => {
        finished = true
        pending.forEach((resolve) => resolve())
      }),
    restore() {
      Reflect.deleteProperty(Element.prototype, 'getAnimations')
      Reflect.deleteProperty(globalThis, 'KeyframeEffect')
    },
  }
}

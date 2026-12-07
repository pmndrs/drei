//* Text probe ==============================
// A story's test is over as soon as its first render commits, while a Text is still waiting for
// its font (and, on WebGPU, for glyph's Wasm). The suite then tears the story down, and a text
// that arrives after that is drawn on a WebGPU device that is already gone, which throws. Stories
// with a Text pass `probe.onSync` to it and `probe.ready` as their play function, so the test
// lasts until the text has been laid out and drawn.

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

export function createTextProbe() {
  let synced = false
  const waiters = new Set<() => void>()

  return {
    /** Forget the previous story's text. Use as the stories' `beforeEach`. */
    reset() {
      synced = false
    },
    /** Pass as the Text's `onSync`. */
    onSync() {
      synced = true
      waiters.forEach((wake) => wake())
    },
    /** Resolves once the text is laid out and two more frames have been drawn. */
    async ready(timeout = 20000) {
      if (!synced) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            waiters.delete(wake)
            reject(new Error(`text probe: no Text was laid out within ${timeout} ms`))
          }, timeout)
          const wake = () => {
            clearTimeout(timer)
            waiters.delete(wake)
            resolve()
          }
          waiters.add(wake)
        })
      }
      await nextFrame()
      await nextFrame()
    },
  }
}

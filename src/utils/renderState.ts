//* Render state save/restore for offscreen passes ==============================
// An offscreen pass (a depth prepass, a shadow capture, a transmission buffer) runs inside whatever
// the caller has bound: a View, a RenderTexture, a Hud, a cube face of a CubeCamera, a
// post-processing pass. Ending it with `setRenderTarget(null)` sends the rest of the caller's frame
// to the canvas (#2876). These helpers put back exactly what was bound.
//
// Type-only three imports: the module is shared by the WebGL and WebGPU builds and both renderers
// satisfy the structural types below.

import type { Color } from 'three'

/** The render-target binding both `WebGLRenderer` and WebGPU's `Renderer` expose. */
export interface RenderTargetBinding {
  getRenderTarget(): unknown
  getActiveCubeFace(): number
  getActiveMipmapLevel(): number
  // `never`: each renderer only accepts its own target class, and the helper only ever hands back
  // what that renderer's getRenderTarget() returned.
  setRenderTarget(target: never, activeCubeFace?: number, activeMipmapLevel?: number): void
}

/**
 * Runs `fn`, then rebinds the render target, cube face and mipmap level that were bound before it,
 * even if `fn` throws. `fn` binds its own targets; its return value is passed through.
 */
export function withRenderTarget<T>(renderer: RenderTargetBinding, fn: () => T): T {
  const target = renderer.getRenderTarget()
  const activeCubeFace = renderer.getActiveCubeFace()
  const activeMipmapLevel = renderer.getActiveMipmapLevel()
  try {
    return fn()
  } finally {
    renderer.setRenderTarget(target as never, activeCubeFace, activeMipmapLevel)
  }
}

/** The clear state both renderers expose. */
export interface ClearState {
  autoClear: boolean
  getClearColor(target: Color): Color
  getClearAlpha(): number
  setClearColor(color: Color, alpha?: number): void
}

/**
 * Saves the clear colour, clear alpha and `autoClear`, and returns a function that restores them.
 * `color` receives the saved colour and is read back on restore, so give each call site its own
 * (allocated once, not per frame).
 */
export function saveClearState(renderer: ClearState, color: Color): () => void {
  renderer.getClearColor(color)
  const alpha = renderer.getClearAlpha()
  const autoClear = renderer.autoClear
  return () => {
    renderer.setClearColor(color, alpha)
    renderer.autoClear = autoClear
  }
}

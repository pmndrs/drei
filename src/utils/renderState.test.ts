import { describe, expect, it } from 'vitest'
import { Color, RenderTarget } from 'three'
import { saveClearState, withRenderTarget } from './renderState'

/** Records bindings and clear state the way both renderers store them. */
function fakeRenderer() {
  const renderer = {
    target: null as RenderTarget | null,
    face: 0,
    mip: 0,
    clearColor: new Color(0, 0, 0),
    clearAlpha: 1,
    autoClear: true,
    getRenderTarget: () => renderer.target,
    getActiveCubeFace: () => renderer.face,
    getActiveMipmapLevel: () => renderer.mip,
    setRenderTarget(target: RenderTarget | null, face = 0, mip = 0) {
      renderer.target = target
      renderer.face = face
      renderer.mip = mip
    },
    getClearColor: (target: Color) => target.copy(renderer.clearColor),
    getClearAlpha: () => renderer.clearAlpha,
    setClearColor(color: Color, alpha = 1) {
      renderer.clearColor.copy(color)
      renderer.clearAlpha = alpha
    },
  }
  return renderer
}

describe('withRenderTarget', () => {
  it('restores the caller target, cube face and mipmap level', () => {
    const renderer = fakeRenderer()
    const outer = new RenderTarget(4, 4)
    const inner = new RenderTarget(2, 2)
    renderer.setRenderTarget(outer, 3, 1)

    const result = withRenderTarget(renderer, () => {
      renderer.setRenderTarget(inner)
      return 'done'
    })

    expect(result).toBe('done')
    expect(renderer.target).toBe(outer)
    expect(renderer.face).toBe(3)
    expect(renderer.mip).toBe(1)
  })

  it('restores the canvas binding when nothing was bound', () => {
    const renderer = fakeRenderer()
    withRenderTarget(renderer, () => renderer.setRenderTarget(new RenderTarget(2, 2), 5, 2))
    expect([renderer.target, renderer.face, renderer.mip]).toEqual([null, 0, 0])
  })

  it('restores the binding when the pass throws', () => {
    const renderer = fakeRenderer()
    const outer = new RenderTarget(4, 4)
    renderer.setRenderTarget(outer, 2, 0)
    expect(() =>
      withRenderTarget(renderer, () => {
        renderer.setRenderTarget(null)
        throw new Error('pass failed')
      })
    ).toThrow('pass failed')
    expect([renderer.target, renderer.face]).toEqual([outer, 2])
  })
})

describe('saveClearState', () => {
  it('restores clear colour, alpha and autoClear', () => {
    const renderer = fakeRenderer()
    renderer.setClearColor(new Color(0.2, 0.4, 0.6), 0.5)
    renderer.autoClear = false

    const restore = saveClearState(renderer, new Color())
    renderer.setClearColor(new Color(1, 1, 1), 1)
    renderer.autoClear = true
    restore()

    expect(renderer.clearColor.toArray()).toEqual(new Color(0.2, 0.4, 0.6).toArray())
    expect(renderer.clearAlpha).toBe(0.5)
    expect(renderer.autoClear).toBe(false)
  })
})

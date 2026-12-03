//* Render state probe (#2876, #2884) ==============================
// Offscreen passes run inside whatever the caller bound: a View, a RenderTexture, a cube face of a
// CubeCamera. The probe binds a cube target at face 3, mip 1 before every update job, checks after
// the captures (just before the root render) that the binding survived, and puts back the original
// so the canvas still renders. `read()` returns the centre texel of the texture a consumer actually
// samples, to check that a finite or on-demand capture is the one on display.

import * as React from 'react'
import { DataUtils, FloatType, HalfFloatType, LinearMipmapLinearFilter, type Texture } from 'three'
import { useFrame, useThree, type RootState } from '@react-three/fiber/extension'
import { CubeRenderTarget } from '#drei-platform'

// Same name on both renderers, different signatures: WebGL fills a buffer, WebGPU returns one.
type PixelReader = {
  isWebGLRenderer?: boolean
  readRenderTargetPixelsAsync(...args: unknown[]): Promise<ArrayLike<number>>
}

export function createRenderStateProbe() {
  let frames = 0
  let failure: string | null = null
  let getState: (() => RootState) | null = null
  const waiters = new Set<() => void>()

  function Probe() {
    const get = useThree((state) => state.get)
    const [target] = React.useState(
      () => new CubeRenderTarget(4, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
    )
    const saved = React.useRef<[unknown, number, number]>([null, 0, 0])
    React.useEffect(() => {
      getState = get
      return () => target.dispose()
    }, [get, target])

    useFrame(
      ({ renderer }) => {
        saved.current = [renderer.getRenderTarget(), renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel()]
        renderer.setRenderTarget(target as never, 3, 1)
      },
      { phase: 'start' }
    )
    useFrame(
      ({ renderer }) => {
        const bound = renderer.getRenderTarget()
        const face = renderer.getActiveCubeFace()
        const mip = renderer.getActiveMipmapLevel()
        if (!failure && (bound !== target || face !== 3 || mip !== 1)) {
          failure = `frame ${frames + 1}: expected the probe target at face 3, mip 1; got ${
            bound === target ? 'the probe target' : bound ? 'another target' : 'the canvas'
          } at face ${face}, mip ${mip}`
        }
        renderer.setRenderTarget(saved.current[0] as never, saved.current[1], saved.current[2])
        frames++
        waiters.forEach((wake) => wake())
      },
      { before: 'render', priority: -1e6 }
    )
    return null
  }

  /** Waits for `count` more probed frames (at least one in total), then throws if a binding was lost. */
  async function frame(count = 1, timeout = 10000) {
    const until = Math.max(frames + count, 1)
    if (frames < until) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`render state probe: only ${frames} frame(s) rendered`)),
          timeout
        )
        const wake = () => {
          if (frames < until) return
          clearTimeout(timer)
          waiters.delete(wake)
          resolve()
        }
        waiters.add(wake)
      })
    }
    if (failure) throw new Error(`An offscreen pass lost the caller's render target. ${failure}`)
  }

  /**
   * The centre texel (linear RGBA) of a render target, or of a texture's own target (cube textures
   * have no back link: pass their target), at cube face 0.
   */
  async function read(source: Texture | { texture: Texture } | null | undefined): Promise<number[]> {
    const target: any = source && 'isTexture' in source ? (source as { renderTarget?: unknown }).renderTarget : source
    if (!target || !getState) throw new Error('render state probe: nothing to read; expected a render target')
    const renderer = getState().renderer as unknown as PixelReader
    const x = Math.floor(target.width / 2)
    const y = Math.floor(target.height / 2)
    const type = target.texture.type
    const buffer =
      type === HalfFloatType ? new Uint16Array(4) : type === FloatType ? new Float32Array(4) : new Uint8Array(4)
    const pixels: ArrayLike<number> = renderer.isWebGLRenderer
      ? await renderer.readRenderTargetPixelsAsync(target, x, y, 1, 1, buffer, 0)
      : await renderer.readRenderTargetPixelsAsync(target, x, y, 1, 1, 0, 0)
    const texel = Array.from(pixels).slice(0, 4)
    if (pixels instanceof Uint16Array) return texel.map((v) => DataUtils.fromHalfFloat(v))
    if (pixels instanceof Uint8Array) return texel.map((v) => v / 255)
    return texel
  }

  /** Throws unless `source` shows the colour a capture cleared it to (red in these stories). */
  async function expectRed(source: Parameters<typeof read>[0], what: string) {
    const [r, g, b] = await read(source)
    if (!(r > 0.5 && g < 0.2 && b < 0.2)) {
      throw new Error(`${what} shows rgb(${[r, g, b].map((v) => v.toFixed(2))}), not its capture (#2884)`)
    }
  }

  return { Probe, frame, read, expectRed }
}

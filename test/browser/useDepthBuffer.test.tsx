import * as React from 'react'
import { createRoot as createLegacyRoot, type RootState as LegacyRootState } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot, useThree, type RootState } from '@react-three/fiber'
import { DataUtils, Scene, Vector3, WebGLCoordinateSystem, WebGLRenderer, type RenderTarget, type Texture } from 'three'
import { MeshBasicNodeMaterial, WebGPURenderer } from 'three/webgpu'
import { texture } from 'three/tsl'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useDepthBuffer as legacyUseDepthBuffer } from '../../src/legacy/Helpers/useDepthBuffer/useDepthBuffer'
import { useDepthBuffer as webgpuUseDepthBuffer } from '../../src/webgpu/Helpers/useDepthBuffer/useDepthBuffer'

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('useDepthBuffer, %s', (rendererType) => {
  const useDepthBuffer = (
    rendererType === 'WebGLRenderer' ? legacyUseDepthBuffer : webgpuUseDepthBuffer
  ) as typeof webgpuUseDepthBuffer
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let root: ReturnType<typeof createLegacyRoot>
  let state: RootState | LegacyRootState
  let depth: Texture | undefined

  beforeEach(async () => {
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    const config = { frameloop: 'never' as const, size: { width: 64, height: 64, top: 0, left: 0 } }
    if (rendererType === 'WebGLRenderer') {
      renderer = new WebGLRenderer({ canvas })
      root = createLegacyRoot(canvas)
      await root.configure({ ...config, gl: renderer })
    } else {
      // WebGPURenderer's WebGL backend, so the test runs without a GPU adapter
      renderer = new WebGPURenderer({ canvas, forceWebGL: true })
      await renderer.init()
      root = createWebGPURoot(canvas) as unknown as typeof root
      await root.configure({ ...config, renderer } as any)
    }
  })

  afterEach(() => {
    root.unmount()
    renderer.dispose()
    canvas.remove()
    depth = undefined
  })

  function Capture({ frames }: { frames?: number; tick?: number }) {
    state = useThree() as RootState
    depth = useDepthBuffer({ size: 64, frames })
    return null
  }

  /** Counts the scene renders into an offscreen target, which are the hook's captures. */
  function countCaptures() {
    const calls = { count: 0 }
    const render = renderer.render.bind(renderer) as (scene: Scene, camera: unknown) => void
    vi.spyOn(renderer, 'render').mockImplementation(((scene: Scene, camera: unknown) => {
      if (scene === state.scene && renderer.getRenderTarget() !== null) calls.count++
      return render(scene, camera)
    }) as any)
    return calls
  }

  // `let count = 0` sat in the hook body, so every re-render started the count again and `frames`
  // only held while the component never re-rendered.
  test('frames limits the captures across re-renders', async () => {
    root.render(<Capture frames={1} tick={0} />)
    await expect.poll(() => depth).toBeDefined()
    const captures = countCaptures()

    state.advance(performance.now())
    root.render(<Capture frames={1} tick={1} />)
    await new Promise((resolve) => setTimeout(resolve, 0))
    state.advance(performance.now())
    state.advance(performance.now())

    expect(captures.count).toBe(1)
  })

  if (rendererType === 'WebGPURenderer') {
    // The copy target was 8 bits per channel, which loses most of a depth value: near the far end of
    // the range one step covers a large distance.
    test('the copied depth keeps more than 8 bits', async () => {
      root.render(
        <>
          <Capture />
          <mesh position={[0, 0, 2]}>
            <planeGeometry />
            <meshBasicMaterial />
          </mesh>
        </>
      )
      await expect.poll(() => depth).toBeDefined()
      state.advance(performance.now())
      const target = (depth as Texture & { renderTarget: RenderTarget }).renderTarget
      const pixel = await (renderer as WebGPURenderer).readRenderTargetPixelsAsync(target, 32, 32, 1, 1)
      const read = pixel instanceof Uint16Array ? DataUtils.fromHalfFloat(pixel[0]) : pixel[0] / 255
      const ndc = new Vector3(0, 0, 2).project(state.camera).z
      const expected = state.camera.coordinateSystem === WebGLCoordinateSystem ? ndc * 0.5 + 0.5 : ndc
      expect(Math.abs(read - expected)).toBeLessThan(0.0005)
    })

    // A mesh in the scene samples the depth while the hook renders the scene. With one target that
    // texture is both the pass's depth attachment and a sampled texture: a usage conflict on WebGPU,
    // a framebuffer feedback loop (INVALID_OPERATION) on the WebGL backend used here.
    test('a mesh sampling the depth does not sample the target being rendered', async () => {
      function Consumer() {
        const depth = useDepthBuffer({ size: 64 })
        const material = React.useMemo(() => {
          const m = new MeshBasicNodeMaterial()
          m.colorNode = texture(depth)
          return m
        }, [depth])
        return (
          <mesh material={material}>
            <planeGeometry />
          </mesh>
        )
      }
      root.render(
        <>
          <Capture />
          <Consumer />
        </>
      )
      await expect.poll(() => depth).toBeDefined()
      const gl = (renderer as WebGPURenderer).backend as unknown as { gl: WebGL2RenderingContext }
      while (gl.gl.getError() !== gl.gl.NO_ERROR);
      state.advance(performance.now())
      state.advance(performance.now())
      expect(gl.gl.getError()).toBe(gl.gl.NO_ERROR)
    })
  }
})

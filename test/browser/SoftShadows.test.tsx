import * as React from 'react'
import { createRoot as createLegacyRoot, useThree, type RootState } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot } from '@react-three/fiber'
import { BasicShadowMap, OrthographicCamera, PCFShadowMap, WebGLRenderer, WebGLRenderTarget } from 'three'
import { RenderTarget, WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { SoftShadows as LegacySoftShadows } from '../../src/legacy/Materials/SoftShadows/SoftShadows'
import { SoftShadows as WebGPUSoftShadows } from '../../src/webgpu/Staging/SoftShadows/SoftShadows'

const SIZE = 64
/** Half the width of the floor the camera sees, in world units */
const EXTENT = 3

describe.each([
  ['WebGLRenderer', 'PCFShadowMap'],
  ['WebGPURenderer', 'PCFShadowMap'],
  ['WebGPURenderer', 'BasicShadowMap'],
] as const)('%s, %s', (rendererType, shadowMapType) => {
  const SoftShadows = rendererType === 'WebGLRenderer' ? LegacySoftShadows : WebGPUSoftShadows
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let root: ReturnType<typeof createLegacyRoot>
  let state: RootState | undefined

  function CaptureState() {
    state = useThree() as RootState
    return null
  }

  beforeEach(async () => {
    state = undefined
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    // Looks straight down at the floor
    const camera = new OrthographicCamera(-EXTENT, EXTENT, EXTENT, -EXTENT, 0.1, 20)
    camera.position.set(0, 10, 0)
    camera.lookAt(0, 0, 0)
    // Keep r3f from fitting the frustum to the canvas size
    ;(camera as any).manual = true
    const config = { camera, frameloop: 'never' as const, size: { width: SIZE, height: SIZE, top: 0, left: 0 } }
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
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = shadowMapType === 'PCFShadowMap' ? PCFShadowMap : BasicShadowMap
  })

  afterEach(() => {
    root.unmount()
    renderer.dispose()
    canvas.remove()
  })

  /** Renders a box above a floor, lit from +x at 45 degrees, and returns a reader for the floor's brightness. */
  async function renderFloor() {
    root.render(
      <>
        <CaptureState />
        <SoftShadows />
        <directionalLight castShadow position={[5, 5, 0]} intensity={3} shadow-mapSize={[512, 512]}>
          <orthographicCamera attach="shadow-camera" args={[-5, 5, 5, -5, 0.1, 20]} />
        </directionalLight>
        <mesh castShadow position={[1.5, 1.5, 0]}>
          <boxGeometry />
          <meshLambertMaterial />
        </mesh>
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[10, 10]} />
          <meshLambertMaterial />
        </mesh>
      </>
    )
    await expect.poll(() => state).toBeDefined()
    const { scene, camera } = state!
    let pixels: ArrayLike<number>
    if (renderer instanceof WebGLRenderer) {
      const target = new WebGLRenderTarget(SIZE, SIZE)
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      pixels = new Uint8Array(SIZE * SIZE * 4)
      renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels as Uint8Array)
      target.dispose()
    } else {
      const target = new RenderTarget(SIZE, SIZE)
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      pixels = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, SIZE, SIZE)) as Uint8Array
      target.dispose()
    }
    renderer.setRenderTarget(null)
    /** Brightness (0-1) of the floor at `x`, on the line under the middle of the box */
    return (x: number) => {
      const column = Math.floor(((x + EXTENT) / (2 * EXTENT)) * SIZE)
      return pixels[((SIZE / 2) * SIZE + column) * 4] / 255
    }
  }

  // Two faults in the WebGPU filter. It rescaled the receiver depth from [-1, 1] to [0, 1], but three
  // passes it in [0, 1] since r183, so the penumbra came out far too wide and the shadow had no dark
  // core. With PCFShadowMap the depth texture was also left on linear filtering, which WebGL2 can't
  // do without a comparison function, so the whole floor was black.
  test('the shadow has a dark core and leaves the rest of the floor lit', async () => {
    const floorAt = await renderFloor()
    expect(floorAt(0)).toBeLessThan(0.1)
    expect(floorAt(-1.5)).toBeGreaterThan(0.65)
    expect(floorAt(-2.5)).toBeGreaterThan(0.65)
  })
})

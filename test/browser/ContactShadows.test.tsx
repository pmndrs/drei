import * as React from 'react'
import { createRoot as createLegacyRoot } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot, useThree, type RootState } from '@react-three/fiber'
import { DataUtils, Group, Mesh, WebGLRenderer, type RenderTarget } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { ContactShadows as LegacyContactShadows } from '../../src/legacy/Materials/ContactShadows/ContactShadows'
import { ContactShadows as WebGPUContactShadows } from '../../src/webgpu/Staging/ContactShadows/ContactShadows'

const RESOLUTION = 64

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('%s', (rendererType) => {
  const ContactShadows = (
    rendererType === 'WebGLRenderer' ? LegacyContactShadows : WebGPUContactShadows
  ) as typeof LegacyContactShadows
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let root: ReturnType<typeof createLegacyRoot>

  beforeEach(async () => {
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    const config = { frameloop: 'never' as const, size: { width: 100, height: 100, top: 0, left: 0 } }
    if (rendererType === 'WebGLRenderer') {
      // Transparent clear, as Canvas sets up: the legacy shadow is drawn into the alpha channel
      renderer = new WebGLRenderer({ canvas, alpha: true })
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
  })

  /** Renders a box resting on contact shadows placed at `x` and returns the shadow texture's pixels. */
  async function shadowAt(x: number): Promise<number[]> {
    let state!: RootState
    const shadows = React.createRef<Group>()
    function Capture() {
      state = useThree() as RootState
      return null
    }
    root.render(
      <>
        <Capture />
        <mesh position={[x + 0.5, 0.5, 0]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial />
        </mesh>
        <ContactShadows ref={shadows} position={[x, 0, 0]} scale={4} resolution={RESOLUTION} far={2} />
      </>
    )
    await expect.poll(() => shadows.current).not.toBeNull()
    state.advance(performance.now())
    const plane = shadows.current!.children[0] as Mesh
    const target = (plane.material as any).map.renderTarget as RenderTarget
    if (renderer instanceof WebGLRenderer) {
      const pixels = new Uint8Array(RESOLUTION * RESOLUTION * 4)
      renderer.readRenderTargetPixels(target as any, 0, 0, RESOLUTION, RESOLUTION, pixels)
      return Array.from(pixels, (value) => value / 255)
    }
    const pixels = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, RESOLUTION, RESOLUTION)) as Uint16Array
    return Array.from(pixels, (value) => DataUtils.fromHalfFloat(value))
  }

  // The blur passes used to render a plane fixed at the world origin through the shadow camera,
  // which moves with <ContactShadows>, so a moved shadow was blurred off-centre and cropped.
  test('a moved shadow matches the same shadow at the origin', async () => {
    const atOrigin = await shadowAt(0)
    const moved = await shadowAt(1.5)
    // The box casts a shadow: the texture is not one flat value
    expect(Math.max(...atOrigin) - Math.min(...atOrigin)).toBeGreaterThan(0.5)
    const difference = Math.max(...atOrigin.map((value, i) => Math.abs(value - moved[i])))
    expect(difference).toBeLessThan(0.02)
  })
})

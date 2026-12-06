import * as React from 'react'
import { createRoot as createLegacyRoot, useThree, type RootState } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot } from '@react-three/fiber'
import { RenderTarget, WebGLRenderer } from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { MeshTransmissionMaterial as LegacyMeshTransmissionMaterial } from '../../src/legacy/Materials/MeshTransmissionMaterial/MeshTransmissionMaterial'
import { MeshTransmissionMaterial as WebGPUMeshTransmissionMaterial } from '../../src/webgpu/Materials/MeshTransmissionMaterial/MeshTransmissionMaterial'

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('%s', (rendererType) => {
  const MeshTransmissionMaterial = (
    rendererType === 'WebGLRenderer' ? LegacyMeshTransmissionMaterial : WebGPUMeshTransmissionMaterial
  ) as typeof LegacyMeshTransmissionMaterial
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
    const config = { frameloop: 'never' as const, size: { width: 100, height: 100, top: 0, left: 0 } }
    if (rendererType === 'WebGLRenderer') {
      renderer = new WebGLRenderer({ canvas, stencil: true })
      root = createLegacyRoot(canvas)
      await root.configure({ ...config, gl: renderer })
    } else {
      // WebGPURenderer's WebGL backend, so the test runs without a GPU adapter
      renderer = new WebGPURenderer({ canvas, forceWebGL: true, stencil: true })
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

  /** The render targets the material renders the scene into during one frame, in order. */
  async function buffersOf(props: React.ComponentProps<typeof MeshTransmissionMaterial>) {
    root.render(
      <>
        <CaptureState />
        <mesh>
          <boxGeometry />
          <MeshTransmissionMaterial backside {...props} />
        </mesh>
      </>
    )
    await expect.poll(() => state).toBeDefined()
    const setRenderTarget = vi.spyOn(renderer, 'setRenderTarget')
    state!.advance(performance.now())
    const calls = setRenderTarget.mock.calls.map(([target]) => target)
    setRenderTarget.mockRestore()
    // The material renders into its buffers, then restores the canvas (null); what the renderer
    // does after that is not the material's
    return calls.slice(0, calls.indexOf(null)) as RenderTarget[]
  }

  // The buffers were created without a stencil attachment, so stencil masks (useMask) had no
  // effect on what the material refracts.
  test('stencilBuffer gives both buffers a stencil attachment', async () => {
    const targets = await buffersOf({ stencilBuffer: true })
    expect(targets.length).toBe(2)
    expect(targets.map((target) => target.stencilBuffer)).toEqual([true, true])
  })

  test('the buffers have no stencil attachment by default', async () => {
    const targets = await buffersOf({})
    expect(targets.length).toBe(2)
    expect(targets.map((target) => target.stencilBuffer)).toEqual([false, false])
  })
})

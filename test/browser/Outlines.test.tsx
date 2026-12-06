import * as React from 'react'
import { createRoot, extend, flushSync, useThree } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot } from '@react-three/fiber'
import {
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  WebGLRenderer,
} from 'three'
import { RenderTarget, WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { Outlines } from '../../src/legacy/Effects/Outlines/Outlines'
import { Outlines as WebGPUOutlines } from '../../src/webgpu/Effects/Outlines/Outlines'

extend({ Mesh, SphereGeometry, MeshBasicMaterial })

const SIZE = 200

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('Outlines thickness, %s', (rendererType) => {
  const Impl = (rendererType === 'WebGLRenderer' ? Outlines : WebGPUOutlines) as typeof Outlines
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let target: RenderTarget
  let root: ReturnType<typeof createRoot>
  let camera: PerspectiveCamera
  let scene: Scene | undefined

  function CaptureScene() {
    scene = useThree((state) => state.scene) as Scene
    return null
  }

  function OutlinedSphere(props: React.ComponentProps<typeof Outlines>) {
    return (
      <mesh>
        <sphereGeometry args={[0.5, 64, 32]} />
        <meshBasicMaterial color="white" />
        <Impl color="red" toneMapped={false} {...props} />
      </mesh>
    )
  }

  /** Width in pixels of the red outline on the left of the sphere, along the middle row. */
  async function outlineWidth(): Promise<number> {
    let row: Uint8Array
    if (renderer instanceof WebGLRenderer) {
      renderer.render(scene!, camera)
      const gl = renderer.getContext()
      row = new Uint8Array(SIZE * 4)
      gl.readPixels(0, SIZE / 2, SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, row)
    } else {
      renderer.setRenderTarget(target)
      renderer.render(scene!, camera)
      renderer.setRenderTarget(null)
      row = (await renderer.readRenderTargetPixelsAsync(target, 0, SIZE / 2, SIZE, 1)) as Uint8Array
    }
    let red = 0
    for (let x = 0; x < SIZE / 2; x++) {
      const [r, g, b] = row.subarray(x * 4, x * 4 + 3)
      if (r > 200 && g < 60 && b < 60) red++
    }
    return red
  }

  function renderAt(distance: number, element: React.ReactNode) {
    camera.position.set(0, 0, distance)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    flushSync(() =>
      root.render(
        <>
          <CaptureScene />
          {element}
        </>
      )
    )
    return outlineWidth()
  }

  beforeEach(async () => {
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    camera = new PerspectiveCamera(50, 1, 0.1, 100)
    const config = {
      camera,
      frameloop: 'never' as const,
      dpr: 1,
      size: { width: SIZE, height: SIZE, top: 0, left: 0 },
    }
    if (rendererType === 'WebGLRenderer') {
      renderer = new WebGLRenderer({ canvas, preserveDrawingBuffer: true })
      root = createRoot(canvas)
      await root.configure({ ...config, gl: renderer })
    } else {
      // WebGPURenderer's WebGL backend, so the test runs without a GPU adapter
      renderer = new WebGPURenderer({ canvas, forceWebGL: true })
      await renderer.init()
      target = new RenderTarget(SIZE, SIZE)
      root = createWebGPURoot(canvas) as unknown as typeof root
      await root.configure({ ...config, renderer } as any)
    }
  })

  afterEach(() => {
    root.unmount()
    target?.dispose()
    renderer.dispose()
    canvas.remove()
  })

  test('screenspace thickness is in pixels and does not change with distance', async () => {
    const near = await renderAt(4, <OutlinedSphere screenspace thickness={4} />)
    const far = await renderAt(8, <OutlinedSphere screenspace thickness={4} />)
    expect(near).toBeGreaterThanOrEqual(3)
    expect(near).toBeLessThanOrEqual(5)
    expect(far).toBeGreaterThanOrEqual(3)
    expect(far).toBeLessThanOrEqual(5)
  })

  test('default thickness is in world units and shrinks with distance', async () => {
    const near = await renderAt(4, <OutlinedSphere thickness={0.2} />)
    const far = await renderAt(8, <OutlinedSphere thickness={0.2} />)
    expect(far).toBeGreaterThan(0)
    // Twice the distance, roughly half the width
    expect(near / far).toBeGreaterThan(1.5)
    expect(near / far).toBeLessThan(2.5)
  })
})

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('Outlines disposal, %s', (rendererType) => {
  const Impl = (rendererType === 'WebGLRenderer' ? Outlines : WebGPUOutlines) as typeof Outlines
  let gpuCanvas: HTMLCanvasElement
  let gpuRenderer: WebGLRenderer | WebGPURenderer
  let gpuRoot: ReturnType<typeof createRoot>

  beforeEach(async () => {
    gpuCanvas = document.createElement('canvas')
    document.body.appendChild(gpuCanvas)
    const config = { frameloop: 'never' as const, size: { width: 100, height: 100, top: 0, left: 0 } }
    if (rendererType === 'WebGLRenderer') {
      gpuRenderer = new WebGLRenderer({ canvas: gpuCanvas })
      gpuRoot = createRoot(gpuCanvas)
      await gpuRoot.configure({ ...config, gl: gpuRenderer })
    } else {
      // WebGPURenderer's WebGL backend, so the test runs without a GPU adapter
      gpuRenderer = new WebGPURenderer({ canvas: gpuCanvas, forceWebGL: true })
      await gpuRenderer.init()
      gpuRoot = createWebGPURoot(gpuCanvas) as unknown as typeof gpuRoot
      await gpuRoot.configure({ ...config, renderer: gpuRenderer } as any)
    }
  })

  afterEach(() => {
    gpuRoot.unmount()
    gpuRenderer.dispose()
    gpuCanvas.remove()
  })

  const parentRef = React.createRef<Mesh>()
  const parentGeometry = new SphereGeometry(0.5, 8, 4)
  const outlineGroup = () => parentRef.current?.children[0] as Group | undefined
  const outlineGeometry = () => (outlineGroup()?.children[0] as Mesh | undefined)?.geometry

  function render(element: React.ReactNode) {
    flushSync(() => gpuRoot.render(element))
  }

  function Outlined({ show = true, angle }: { show?: boolean; angle?: number }) {
    return (
      <mesh ref={parentRef} geometry={parentGeometry}>
        <meshBasicMaterial />
        {show ? <Impl angle={angle} /> : null}
      </mesh>
    )
  }

  function watchDispose(geometry: BufferGeometry) {
    const state = { disposed: false }
    geometry.addEventListener('dispose', () => (state.disposed = true))
    return state
  }

  // The unmount cleanup read the group from the ref, which React has already cleared by then,
  // so the creased copy of the parent geometry leaked on every unmount.
  test('unmounting disposes the creased geometry and leaves the parent geometry alone', async () => {
    const parent = watchDispose(parentGeometry)
    render(<Outlined />)
    await expect.poll(outlineGeometry).toBeDefined()
    const creasedGeometry = outlineGeometry()!
    expect(creasedGeometry).not.toBe(parentGeometry)
    const creased = watchDispose(creasedGeometry)

    render(<Outlined show={false} />)
    await expect.poll(() => creased.disposed).toBe(true)
    expect(parent.disposed).toBe(false)
  })

  // Whether the outline geometry was a creased copy was decided from the current `angle`, so
  // switching angle to 0 leaked the copy, and switching away from 0 disposed the parent's geometry.
  test('changing angle disposes only creased copies, never the parent geometry', async () => {
    const parent = watchDispose(parentGeometry)
    render(<Outlined />)
    await expect.poll(outlineGeometry).toBeDefined()
    const creased = watchDispose(outlineGeometry()!)

    render(<Outlined angle={0} />)
    expect(outlineGeometry()).toBe(parentGeometry)
    expect(creased.disposed).toBe(true)

    render(<Outlined angle={Math.PI} />)
    expect(outlineGeometry()).not.toBe(parentGeometry)
    expect(parent.disposed).toBe(false)

    render(<Outlined angle={0} />)
    render(<Outlined show={false} angle={0} />)
    expect(parent.disposed).toBe(false)
  })
})

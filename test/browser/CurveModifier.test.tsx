import * as React from 'react'
import { createRoot, extend, flushSync, useThree } from '@react-three/fiber/legacy'
import { createRoot as createWebGPURoot } from '@react-three/fiber'
import {
  BoxGeometry,
  CatmullRomCurve3,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RenderTarget, WebGPURenderer } from 'three/webgpu'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { CurveModifier, type CurveModifierRef } from '../../src/core/Geometry/CurveModifier/CurveModifier'

// This project resolves #drei-platform to the WebGL set, as /legacy ships it. The root entry is
// built with the WebGPU set, so for the WebGPURenderer runs CurveModifier gets the Flow that
// drei-platform-webgpu.ts exports instead. The platform files are not imported whole: modules
// they pull in import #drei-platform themselves, which would wait on this factory.
const platform = vi.hoisted(() => ({ webgpu: false }))
vi.mock('#drei-platform', async () => {
  const { Flow: GLSLFlow } = await import('three/examples/jsm/modifiers/CurveModifier.js')
  const { CurveModifierFlow: WebGPUFlow } = await import('../../src/webgpu/Geometry/CurveModifier/CurveModifierFlow')
  return {
    CurveModifierFlow: function (mesh: Mesh, numberOfCurves?: number) {
      return platform.webgpu ? new WebGPUFlow(mesh, numberOfCurves) : new GLSLFlow(mesh, numberOfCurves)
    },
  }
})

extend({ Mesh, BoxGeometry, MeshBasicMaterial })

const SIZE = 200
const RADIUS = 2

// A circle of radius 2 in the XZ plane, seen from above
const curve = new CatmullRomCurve3(
  Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2
    return new Vector3(Math.cos(a) * RADIUS, 0, Math.sin(a) * RADIUS)
  }),
  true
)
// A bar a quarter of the circle long. Unbent it lies across the middle of the view.
const geometry = new BoxGeometry((Math.PI * RADIUS) / 2, 0.15, 0.15, 64, 1, 1)

/** Signed difference of two angles, in (-PI, PI]. */
const angleBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

describe.each(['WebGLRenderer', 'WebGPURenderer'] as const)('CurveModifier, %s', (rendererType) => {
  let canvas: HTMLCanvasElement
  let renderer: WebGLRenderer | WebGPURenderer
  let target: RenderTarget
  let root: ReturnType<typeof createRoot>
  let camera: PerspectiveCamera
  let scene: Scene | undefined
  let modifier: React.RefObject<CurveModifierRef | null>

  function CaptureScene() {
    scene = useThree((state) => state.scene) as Scene
    return null
  }

  /** The lit pixels: how many, where their centroid sits around the view's centre, and how close to the centre any is. */
  async function measure() {
    let pixels: Uint8Array
    if (renderer instanceof WebGLRenderer) {
      renderer.render(scene!, camera)
      const gl = renderer.getContext()
      pixels = new Uint8Array(SIZE * SIZE * 4)
      gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    } else {
      renderer.setRenderTarget(target)
      renderer.render(scene!, camera)
      renderer.setRenderTarget(null)
      pixels = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, SIZE, SIZE)) as Uint8Array
    }
    let count = 0
    let sx = 0
    let sy = 0
    let nearest = Infinity
    let farthest = 0
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (pixels[(y * SIZE + x) * 4] < 128) continue
        const dx = x + 0.5 - SIZE / 2
        const dy = y + 0.5 - SIZE / 2
        const d = Math.hypot(dx, dy)
        count++
        sx += dx
        sy += dy
        nearest = Math.min(nearest, d)
        farthest = Math.max(farthest, d)
      }
    }
    return { count, angle: Math.atan2(sy, sx), nearest, farthest }
  }

  beforeEach(async () => {
    platform.webgpu = rendererType === 'WebGPURenderer'
    canvas = document.createElement('canvas')
    document.body.appendChild(canvas)
    camera = new PerspectiveCamera(50, 1, 0.1, 100)
    camera.position.set(0, 8, 0)
    camera.up.set(0, 0, -1)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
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

    modifier = React.createRef<CurveModifierRef>()
    flushSync(() =>
      root.render(
        <>
          <CaptureScene />
          <CurveModifier ref={modifier} curve={curve}>
            <mesh geometry={geometry}>
              <meshBasicMaterial color="white" />
            </mesh>
          </CurveModifier>
        </>
      )
    )
    await expect.poll(() => modifier.current?.object3D.parent).toBe(scene)
    await expect.poll(() => modifier.current?.curveArray[0]).toBe(curve)
  })

  afterEach(() => {
    root.unmount()
    target?.dispose()
    renderer.dispose()
    canvas.remove()
  })

  // On the WebGPU build CurveModifier used the GLSL Flow, whose onBeforeCompile WebGPURenderer
  // ignores, so the bar was drawn straight across the middle of the view.
  test('bends the mesh onto the curve', async () => {
    const { count, nearest, farthest } = await measure()
    expect(count).toBeGreaterThan(100)
    // Every lit pixel sits on the ring, none near the centre where the straight bar would cross
    expect(nearest / farthest).toBeGreaterThan(0.75)
  })

  test('uniforms.pathOffset.value moves the mesh along the curve', async () => {
    const before = await measure()
    const uniform = modifier.current!.uniforms.pathOffset
    uniform.value += 0.5
    expect(uniform.value).toBeCloseTo(0.5)
    const after = await measure()
    expect(after.count).toBeGreaterThan(100)
    expect(after.nearest / after.farthest).toBeGreaterThan(0.75)
    // Half the curve: the opposite side of the circle
    expect(Math.abs(angleBetween(before.angle, after.angle))).toBeCloseTo(Math.PI, 0)
  })

  test('moveAlongCurve moves the mesh along the curve', async () => {
    const before = await measure()
    modifier.current!.moveAlongCurve(0.25)
    expect(modifier.current!.uniforms.pathOffset.value).toBeCloseTo(0.25)
    const after = await measure()
    // A quarter of the curve
    expect(Math.abs(angleBetween(before.angle, after.angle))).toBeCloseTo(Math.PI / 2, 0)
  })

  test('uniforms.spineLength.value is the curve length', () => {
    expect(modifier.current!.uniforms.spineLength.value).toBeCloseTo(curve.getLength())
  })
})

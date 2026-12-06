import * as React from 'react'
import { createRoot, extend, flushSync, useThree } from '@react-three/fiber/legacy'
import { Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, WebGLRenderer } from 'three'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { Outlines } from '../../src/experimental/Effects/Outlines/Outlines'

extend({ Mesh, SphereGeometry, MeshBasicMaterial })

const SIZE = 200

let canvas: HTMLCanvasElement
let renderer: WebGLRenderer
let root: ReturnType<typeof createRoot>
let camera: PerspectiveCamera
let scene: Scene | undefined

function CaptureScene() {
  scene = useThree((state) => state.scene) as Scene
  return null
}

beforeEach(async () => {
  canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  renderer = new WebGLRenderer({ canvas, preserveDrawingBuffer: true })
  camera = new PerspectiveCamera(50, 1, 0.1, 100)
  root = createRoot(canvas)
  await root.configure({
    gl: renderer,
    camera,
    frameloop: 'never',
    dpr: 1,
    size: { width: SIZE, height: SIZE, top: 0, left: 0 },
  })
})

afterEach(() => {
  root.unmount()
  renderer.dispose()
  canvas.remove()
})

function OutlinedSphere({ meshRef, ...props }: React.ComponentProps<typeof Outlines> & { meshRef?: React.Ref<Mesh> }) {
  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[0.5, 64, 32]} />
      <meshBasicMaterial color="white" />
      <Outlines color="red" toneMapped={false} {...props} />
    </mesh>
  )
}

/** Width in pixels of the red outline on the left of the sphere, along the middle row. */
function outlineWidth(): number {
  renderer.render(scene!, camera)
  const gl = renderer.getContext()
  const row = new Uint8Array(SIZE * 4)
  gl.readPixels(0, SIZE / 2, SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, row)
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

describe('Outlines', () => {
  test('screenspace thickness is in pixels and does not change with distance', () => {
    const near = renderAt(4, <OutlinedSphere screenspace thickness={4} />)
    const far = renderAt(8, <OutlinedSphere screenspace thickness={4} />)
    expect(near).toBeGreaterThanOrEqual(3)
    expect(near).toBeLessThanOrEqual(5)
    expect(far).toBeGreaterThanOrEqual(3)
    expect(far).toBeLessThanOrEqual(5)
  })

  test('default thickness is in world units and shrinks with distance', () => {
    const near = renderAt(4, <OutlinedSphere thickness={0.2} />)
    const far = renderAt(8, <OutlinedSphere thickness={0.2} />)
    expect(far).toBeGreaterThan(0)
    // Twice the distance, roughly half the width
    expect(near / far).toBeGreaterThan(1.5)
    expect(near / far).toBeLessThan(2.5)
  })
})
